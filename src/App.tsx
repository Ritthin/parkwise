import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence, useInView } from 'framer-motion'
import { Activity, ArrowDownRight, ArrowRight, Bell, Bike, Bot, CalendarDays, Car, Check, ChevronRight, Download, LayoutDashboard, MapPin, Menu, Moon, ParkingCircle, Plus, QrCode, Receipt, Search, Settings, ShieldCheck, SlidersHorizontal, Sparkles, Sun, Tag, Ticket, Trash2, Users, Wallet, Wrench, X, Zap } from 'lucide-react'
import gsap from 'gsap'
import Lenis from 'lenis'
import { flushSync } from 'react-dom'
import { Logo } from './components/Logo'
import ReviewDeck from './components/ReviewDeck'
import { ErrorBoundary } from './components/ErrorBoundary'
import Assistant from './components/Assistant'
import { AiError, aiInsights, aiRecommend, aiStatus, type AiContext } from './lib/ai'
import { read, save, validBookings, validSlots, validTheme, validVehicles } from './lib/store'
import { MAX_HOURS, PROMOS, VEHICLE_TYPES, csvCell, downloadFile, fits, heuristicPick, initialSlots, localDate, makeSeedBookings, money, normalizePlate, priceFor, rates, receiptText, seedVehicles, slotsByLevel, validPlate, type Booking, type Slot, type SlotStatus, type Vehicle, type VehicleType } from './lib/parking'

// Heavy parts load on demand so the first paint stays fast.
const GarageScene = lazy(() => import('./components/GarageScene'))
const Charts = lazy(() => import('./components/Charts'))

const hasWebGL = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false } }
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function CarTop() { return <svg viewBox="0 0 24 40" width="22" height="36" aria-hidden="true"><rect x="3" y="2" width="18" height="36" rx="7" fill="currentColor" opacity=".9" /><rect x="6" y="9" width="12" height="7" rx="2" fill="var(--bg)" opacity=".8" /><rect x="6" y="26" width="12" height="5" rx="2" fill="var(--bg)" opacity=".7" /><rect x="0.5" y="8" width="3" height="7" rx="1.5" fill="currentColor" opacity=".6" /><rect x="20.5" y="8" width="3" height="7" rx="1.5" fill="currentColor" opacity=".6" /><rect x="0.5" y="26" width="3" height="7" rx="1.5" fill="currentColor" opacity=".6" /><rect x="20.5" y="26" width="3" height="7" rx="1.5" fill="currentColor" opacity=".6" /></svg> }
function BayArt({ slot }: { slot: Slot }) {
  if (slot.status === 'occupied') return <CarTop />
  if (slot.status === 'reserved') return <Ticket size={20} />
  if (slot.status === 'maintenance') return <Wrench size={19} />
  return slot.type === 'EV' ? <Zap size={21} /> : slot.type === 'Bike' ? <Bike size={21} /> : <span className="bay-p">P</span>
}

function Stat({ label, value, sub, icon: Icon, delay = 0 }: { label: string; value: string; sub: string; icon: any; delay?: number }) {
  const ref = useRef(null)
  const visible = useInView(ref, { once: true })
  return <motion.div ref={ref} className="stat glass" initial={{ opacity: 0, y: 22 }} animate={visible ? { opacity: 1, y: 0 } : {}} transition={{ delay, duration: .55 }}><div className="stat-head"><span>{label}</span><Icon size={17} /></div><strong>{value}</strong><small>{sub}</small></motion.div>
}

function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => read('theme', 'dark', validTheme))
  const [role, setRole] = useState<'customer' | 'admin'>(() => read('role', 'customer', v => v === 'admin' || v === 'customer'))
  const [page, setPage] = useState('Overview')
  const [menu, setMenu] = useState(false)
  const [slots, setSlots] = useState<Slot[]>(() => read('slots', initialSlots, validSlots))
  const [bookings, setBookings] = useState<Booking[]>(() => read('bookings', makeSeedBookings(), validBookings))
  const [vehicles, setVehicles] = useState<Vehicle[]>(() => read('vehicles', seedVehicles(), validVehicles))
  const [selected, setSelected] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [typeFilter, setTypeFilter] = useState('All')
  const [levelFilter, setLevelFilter] = useState('All')
  const [modal, setModal] = useState<'booking' | 'vehicle' | 'receipt' | null>(null)
  const [toast, setToast] = useState('')
  const [duration, setDuration] = useState(2)
  const [vehiclePlate, setVehiclePlate] = useState('')
  const [promo, setPromo] = useState('')
  const [arrival, setArrival] = useState(localDate())
  const [receiptId, setReceiptId] = useState<string | null>(null)
  const [notifications, setNotifications] = useState(['Welcome to PARKWISE. Your smarter parking experience starts here.'])
  const [menuSearch, setMenuSearch] = useState('')
  const [showNotifications, setShowNotifications] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  // AI slot picker
  const [aiPlate, setAiPlate] = useState('')
  const [aiHours, setAiHours] = useState(2)
  const [aiPref, setAiPref] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const [aiPick, setAiPick] = useState<{ slotId: string; reason: string; source: 'ai' | 'offline' } | null>(null)
  // AI briefing + status
  const [briefing, setBriefing] = useState<{ text: string; source: 'ai' | 'offline' } | null>(null)
  const [briefingBusy, setBriefingBusy] = useState(false)
  const [aiOnline, setAiOnline] = useState<boolean | null>(null)

  const toastTimer = useRef<number | undefined>(undefined)
  const lenisRef = useRef<Lenis | null>(null)
  const menuSearchRef = useRef<HTMLInputElement>(null)
  const webgl = useMemo(hasWebGL, [])

  const selectedSlot = slots.find(s => s.id === selected)
  const available = slots.filter(s => s.status === 'available').length
  const active = bookings.filter(b => b.status === 'Confirmed').length
  const revenue = bookings.filter(b => b.status === 'Completed').reduce((n, b) => n + b.amount, 0)
  const receiptBooking = bookings.find(b => b.id === receiptId)
  const aiCtx: AiContext = { role, slots, bookings, vehicles }

  const filteredSlots = useMemo(() => {
    const q = search.trim().toLowerCase()
    return slots.filter(s =>
      (!q || s.id.toLowerCase().includes(q) || s.level.toLowerCase().includes(q) || s.type.toLowerCase().includes(q)) &&
      (filter === 'All' || s.status === filter.toLowerCase()) &&
      (typeFilter === 'All' || s.type === typeFilter) &&
      (levelFilter === 'All' || s.level === levelFilter))
  }, [slots, search, filter, typeFilter, levelFilter])

  // Booking modal derived values
  const bookable = selectedSlot ? vehicles.filter(v => fits(v.type, selectedSlot.type)) : []
  const chosenVehicle = bookable.find(v => v.plate === vehiclePlate) || bookable[0]
  const price = selectedSlot ? priceFor(selectedSlot.type, duration, promo) : null

  // ---- persistence & chrome ------------------------------------------------
  useEffect(() => { save('slots', slots); save('bookings', bookings); save('vehicles', vehicles); save('theme', theme); save('role', role) }, [slots, bookings, vehicles, theme, role])
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  useEffect(() => { // smooth scrolling (created once; skipped for reduced-motion users)
    if (reducedMotion()) return
    const lenis = new Lenis({ duration: 1.05, smoothWheel: true })
    lenisRef.current = lenis
    let raf = 0
    const loop = (t: number) => { lenis.raf(t); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); lenis.destroy(); lenisRef.current = null }
  }, [])
  const locked = menu || modal !== null
  useEffect(() => { // lock page scroll while a drawer/modal is open
    document.body.style.overflow = locked ? 'hidden' : ''
    if (locked) lenisRef.current?.stop(); else lenisRef.current?.start()
    return () => { document.body.style.overflow = '' }
  }, [locked])

  useEffect(() => {
    if (page !== 'Overview' || reducedMotion()) return
    const ctx = gsap.context(() => {
      gsap.fromTo('.hero-kicker', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .7 })
      gsap.fromTo('.hero-title > span', { y: 70, opacity: 0 }, { y: 0, opacity: 1, duration: .85, stagger: .12, ease: 'power3.out', delay: .15 })
    })
    return () => ctx.revert()
  }, [page])

  useEffect(() => { // Escape closes overlays; Ctrl/Cmd+K opens menu search
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setMenu(false); setShowNotifications(false); setModal(null); setAssistantOpen(false) }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setMenu(true); setTimeout(() => menuSearchRef.current?.focus(), 250) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ---- actions -------------------------------------------------------------
  const flash = (message: string) => { setToast(message); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(''), 2800) }
  const notify = (message: string) => { flash(message); setNotifications(n => [message, ...n].slice(0, 8)) }
  const updateSlot = (id: string, status: SlotStatus) => setSlots(old => old.map(s => s.id === id ? { ...s, status } : s))
  const releaseSlot = (id: string) => setSlots(old => old.map(s => s.id === id && s.status === 'reserved' ? { ...s, status: 'available' } : s))

  const openBooking = (slotId?: string, plate?: string) => {
    if (slotId) setSelected(slotId)
    if (plate) setVehiclePlate(plate)
    setPromo(''); setArrival(localDate()); setModal('booking')
  }
  const newBookingId = () => { let id = ''; do { id = `PW-${Math.floor(20000 + Math.random() * 70000)}` } while (bookings.some(b => b.id === id)); return id }
  const book = () => {
    if (!selectedSlot || selectedSlot.status !== 'available') return notify('Choose an available space first.')
    if (!chosenVehicle) return notify('Add a vehicle that fits this slot type first.')
    if (!arrival || arrival < localDate()) return notify('Choose today or a future arrival date.')
    const p = priceFor(selectedSlot.type, duration, promo)
    if (p.error) return notify(p.error)
    const item: Booking = { id: newBookingId(), slot: selectedSlot.id, date: arrival, hours: duration, vehicle: chosenVehicle.plate, type: selectedSlot.type, amount: p.total, status: 'Confirmed', created: Date.now(), ...(p.promo ? { promo: p.promo, discount: p.discount } : {}) }
    setBookings(old => [item, ...old]); updateSlot(selectedSlot.id, 'reserved')
    setReceiptId(item.id); setModal('receipt'); setAiPick(null)
    notify('Your parking space is confirmed.')
  }
  const cancel = (b: Booking) => { if (b.status !== 'Confirmed') return; setBookings(old => old.map(x => x.id === b.id ? { ...x, status: 'Cancelled' } : x)); releaseSlot(b.slot); notify('Booking cancelled. The slot is available again.') }
  const checkOut = (b: Booking) => { if (b.status !== 'Confirmed') return; setBookings(old => old.map(x => x.id === b.id ? { ...x, status: 'Completed' } : x)); releaseSlot(b.slot); notify('Checkout complete. Your demo receipt is ready.') }
  const extend = (b: Booking) => {
    if (b.status !== 'Confirmed') return
    if (b.hours >= MAX_HOURS) return notify(`Bookings can be extended up to ${MAX_HOURS} hours.`)
    const rate = rates[(VEHICLE_TYPES.includes(b.type as VehicleType) ? b.type : 'Car') as VehicleType]
    setBookings(old => old.map(x => x.id === b.id ? { ...x, hours: x.hours + 1, amount: x.amount + rate } : x))
    notify(`Booking ${b.id} extended by 1 hour (+${money(rate)}).`)
  }
  const removeVehicle = (v: Vehicle) => {
    if (bookings.some(b => b.status === 'Confirmed' && b.vehicle === v.plate)) return notify('This vehicle has an active booking. Cancel or check out first.')
    setVehicles(old => old.filter(x => x.plate !== v.plate)); notify('Vehicle removed.')
  }
  const toggleMaintenance = () => {
    if (!selectedSlot) return notify('Select a slot first.')
    if (['occupied', 'reserved'].includes(selectedSlot.status)) return notify('Occupied or reserved slots cannot be taken offline.')
    updateSlot(selectedSlot.id, selectedSlot.status === 'maintenance' ? 'available' : 'maintenance'); notify('Slot status updated.')
  }
  const exportBookings = () => {
    const header = ['Reference', 'Slot', 'Date', 'Hours', 'Vehicle', 'Type', 'Amount', 'Promo', 'Status']
    const rows = bookings.map(b => [b.id, b.slot, b.date, b.hours, b.vehicle, b.type, b.amount, b.promo || '', b.status])
    downloadFile('parkwise-bookings.csv', '\uFEFF' + [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8')
    notify('Your bookings export is ready.')
  }
  const downloadReceipt = (b: Booking) => { downloadFile(`parkwise-receipt-${b.id}.txt`, receiptText(b), 'text/plain;charset=utf-8'); flash('Receipt downloaded.') }

  // Theme switch: circular reveal from the clicked button (View Transitions API), graceful fallback elsewhere.
  const toggleTheme = (e?: { currentTarget: Element }) => {
    const next = theme === 'dark' ? 'light' : 'dark'
    const apply = () => { flushSync(() => setTheme(next)); document.documentElement.dataset.theme = next }
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }
    if (!doc.startViewTransition || reducedMotion()) { document.documentElement.classList.add('theme-fade'); apply(); setTimeout(() => document.documentElement.classList.remove('theme-fade'), 450); return }
    const r = e?.currentTarget.getBoundingClientRect()
    const x = r ? r.left + r.width / 2 : innerWidth / 2, y = r ? r.top + r.height / 2 : 0
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    const t = doc.startViewTransition(apply)
    t.ready.then(() => document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {})
  }
  const setSlotStatus = (status: SlotStatus) => {
    if (!selectedSlot) return notify('Select a slot first.')
    if (selectedSlot.status === 'reserved') return notify('This slot has an active booking. Cancel or check out the booking first.')
    if (selectedSlot.status === status) return notify(`${selectedSlot.id} is already ${status}.`)
    updateSlot(selectedSlot.id, status); notify(`Slot ${selectedSlot.id} set to ${status}.`)
  }
  const go = (name: string) => { setPage(name); setMenu(false); setMenuSearch(''); setSelected(null); if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true }); else window.scrollTo({ top: 0 }) }
  const switchRole = (r: 'customer' | 'admin') => { if (r === role) return; setRole(r); go('Overview'); notify(r === 'admin' ? 'Admin console enabled — manage slots, bookings and users.' : 'Switched to the customer view.') }

  // ---- AI features ---------------------------------------------------------
  const runPick = async () => {
    const v = vehicles.find(x => x.plate === aiPlate) || vehicles[0]
    if (!v) { notify('Add a vehicle first so we can match a slot.'); return setModal('vehicle') }
    setAiBusy(true); setAiPick(null)
    const pref = aiPref.trim().slice(0, 200)
    try {
      const r = await aiRecommend(v.type, aiHours, pref, aiCtx)
      const ok = r.slotId && slots.find(s => s.id === r.slotId && s.status === 'available' && fits(v.type, s.type))
      if (ok) return setAiPick({ slotId: ok.id, reason: r.reason || `${ok.id} looks like the best fit.`, source: 'ai' })
      if (!r.slotId && r.reason) return notify(r.reason)
      throw new AiError('invalid', 'invalid')
    } catch {
      const h = heuristicPick(slots, v.type, pref)
      if (h) setAiPick({ ...h, source: 'offline' }); else notify(`No free ${v.type} slots right now.`)
    } finally { setAiBusy(false) }
  }
  const localBriefing = () => {
    const usable = slots.filter(s => s.status !== 'maintenance').length || 1
    const busy = slots.filter(s => s.status === 'occupied' || s.status === 'reserved').length
    const levels = slotsByLevel(slots).sort((a, b) => b.free - a.free)
    const cancelled = bookings.filter(b => b.status === 'Cancelled').length
    return [`• Occupancy is ${Math.round(busy / usable * 100)}% (${busy} of ${usable} usable slots in use).`, `• ${levels[0]?.level} has the most free space (${levels[0]?.free}); ${levels[levels.length - 1]?.level} is the tightest (${levels[levels.length - 1]?.free} free).`, `• ${active} active booking(s), ${cancelled} cancelled, ${money(revenue)} completed revenue.`, `• ${slots.filter(s => s.status === 'maintenance').length} slot(s) offline for maintenance — review them to restore capacity.`].join('\n')
  }
  const runBriefing = async () => {
    setBriefingBusy(true)
    try { setBriefing({ text: await aiInsights(aiCtx), source: 'ai' }) }
    catch (e) { setBriefing({ text: localBriefing(), source: 'offline' }); if (e instanceof AiError && e.code !== 'unavailable' && e.code !== 'not_configured') flash(e.message) }
    finally { setBriefingBusy(false) }
  }
  const checkAi = async () => { setAiOnline(null); setAiOnline(await aiStatus()) }

  // ---- views ---------------------------------------------------------------
  const nav = [{ name: 'Overview', icon: LayoutDashboard }, { name: 'Find parking', icon: MapPin }, { name: 'My bookings', icon: Ticket }, { name: 'My vehicles', icon: Car }, { name: 'History & receipts', icon: Wallet }, { name: 'Analytics', icon: Activity }, { name: 'Settings', icon: Settings }]
  const adminNav = [{ name: 'Overview', icon: LayoutDashboard }, { name: 'Find parking', icon: MapPin }, { name: 'Slot management', icon: ParkingCircle }, { name: 'Booking management', icon: Ticket }, { name: 'Users & vehicles', icon: Users }, { name: 'Analytics', icon: Activity }, { name: 'Settings', icon: Settings }]
  const navItems = (role === 'admin' ? adminNav : nav).filter(n => n.name.toLowerCase().includes(menuSearch.trim().toLowerCase()))

  const renderMap = (admin = false, list: Slot[] = slots) => {
    const groups = [...new Set(list.map(x => x.level))].map(level => ({ level, items: list.filter(x => x.level === level) }))
    return <div className="map-wrap"><div className="map-top"><div><span className="eyebrow">CENTRAL PLAZA · CHENNAI</span><h3>Parking floor plan</h3></div><div className="map-level">{levelFilter === 'All' ? 'All levels' : levelFilter} · {list.filter(x => x.status === 'available').length} free</div></div>
    {list.length ? <div className="lot">{groups.map(g => <div className="lot-level" key={g.level}><div className="lot-level-head"><b>{g.level}</b><span>{g.items.filter(x => x.status === 'available').length} of {g.items.length} free</span></div><div className="lot-bays">{g.items.map(x => <button key={x.id} aria-label={`${x.id}, ${x.type}, ${x.level}, ${x.status}`} aria-pressed={selected === x.id} title={`${x.id} · ${x.type} · ${x.status}`} className={`bay ${x.status} ${x.type.toLowerCase()} ${selected === x.id ? 'chosen' : ''} ${aiPick?.slotId === x.id ? 'ai-chosen' : ''}`} onClick={() => { setSelected(x.id); if (!admin && x.status !== 'available') notify(`${x.id} is ${x.status}. Choose a gold slot.`) }}><span className="bay-art"><BayArt slot={x} /></span><b>{x.id}</b><em>{x.type === 'EV' ? 'EV' : x.type === 'Bike' ? 'BIKE' : x.status === 'available' ? 'OPEN' : x.status === 'occupied' ? 'TAKEN' : x.status === 'reserved' ? 'BOOKED' : 'OFF'}</em></button>)}</div><div className="lot-lane" aria-hidden="true"><span>ENTRANCE LANE</span></div></div>)}</div> : <p className="empty-text">No slots match your filters.</p>}
    <div className="legend"><span><i className="available-dot" /> Available</span><span><i className="occupied-dot" /> Occupied</span><span><i className="reserved-dot" /> Reserved</span><span><i className="maintenance-dot" /> Maintenance</span></div>
    {selectedSlot && <motion.div className="selected-detail" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}><div><b>{selectedSlot.id} · {selectedSlot.type} parking</b><small>{selectedSlot.level} · {selectedSlot.status}</small></div><strong>{money(rates[selectedSlot.type])}<small>/hr</small></strong>{selectedSlot.status === 'available' && !admin && <button className="button button-light compact" onClick={() => openBooking()}>Book this slot <ArrowRight size={15} /></button>}{admin && <div className="slot-control" role="group" aria-label="Slot controls"><button className="button button-outline compact" onClick={() => setSlotStatus('available')}>Available</button><button className="button button-outline compact" onClick={() => setSlotStatus('occupied')}>Occupied</button><button className="button button-outline compact" onClick={() => setSlotStatus('maintenance')}>Maintenance</button></div>}</motion.div>}</div>
  }

  const overview = <><section className="hero-grid"><div className="hero-copy"><div className="hero-kicker"><span className="pulse" /> SMART PARKING PLATFORM <span className="hero-line" /></div><h1 className="hero-title"><span>Parking,</span><span className="muted-title">without the</span><span>guesswork<span className="period">.</span></span></h1><p>Find a spot before you arrive. Reserve in seconds. Make every journey feel effortless.</p><div className="hero-buttons"><button className="button button-light" onClick={() => go('Find parking')}>Find your space <ArrowRight size={17} /></button><button className="text-button" onClick={() => setAssistantOpen(true)}>Ask the AI assistant <Bot size={17} /></button></div><div className="hero-proof"><div className="proof-avatars"><i>R</i><i>A</i><i>K</i></div><span><b>Built for better arrivals</b><small>One simple place to park smarter.</small></span></div></div>
    <div className="car-stage"><div className="car-orbit orbit-one" /><div className="car-orbit orbit-two" /><div className="car-glow" /><div className="car-label"><span className="pulse" /> LIVE · 3 LEVELS · 30 BAYS</div>
      {webgl && <ErrorBoundary fallback={null} label="3D scene"><Suspense fallback={null}><GarageScene /></Suspense></ErrorBoundary>}
      <div className="car-caption"><span>EVERY LEVEL. EVERY BAY.</span><b>See your spot before you arrive.</b></div></div></section>
    <div className="stats-grid"><Stat label="Total parking spaces" value="1,240" sub="+12% capacity this quarter" icon={ParkingCircle} /><Stat label="Available right now" value={String(available).padStart(2, '0')} sub="Across your demo facility" icon={Zap} delay={.08} /><Stat label="Active reservations" value={String(active).padStart(2, '0')} sub="Ready for arrival" icon={CalendarDays} delay={.16} /><Stat label="Demo revenue" value={money(revenue)} sub="Completed demo sessions" icon={Wallet} delay={.24} /></div>
    <section className="section-block"><div className="section-heading"><div><span className="eyebrow">YOUR NEXT MOVE</span><h2>Everything in <em>its place.</em></h2></div><button className="text-button" onClick={() => go('Find parking')}>Open parking map <ArrowRight size={16} /></button></div><div className="overview-grid"><div className="panel map-panel">{renderMap()}</div><div className="panel side-panel"><div className="panel-title"><div><span className="eyebrow">QUICK ACCESS</span><h3>Your reservations</h3></div><button className="icon-button" onClick={() => go('My bookings')} aria-label="Open bookings"><ArrowRight size={17} /></button></div>{bookings.filter(b => b.status === 'Confirmed').slice(0, 3).map(b => <BookingRow key={b.id} booking={b} onCancel={cancel} />)}{!bookings.some(b => b.status === 'Confirmed') && <p className="empty-text">No active reservations yet. Your next space is waiting.</p>}<button className="button button-outline full" onClick={() => go('My bookings')}>All bookings <ChevronRight size={16} /></button><div className="tip-card"><Sparkles size={17} /><div><b>Smart tip</b><p>Reserve ahead during peak hours to spend less time searching. Try “Recommend with AI” on the Find parking page.</p></div></div></div></div></section>
    <section className="section-block pricing-section"><div className="section-heading"><div><span className="eyebrow">SIMPLE, TRANSPARENT RATES</span><h2>Good parking. <em>Clear pricing.</em></h2></div><span className="muted-note">Demo rates · per hour</span></div><div className="pricing-grid">{[{ type: 'Bike', price: rates.Bike, icon: Bike, desc: 'Quick stops & everyday rides' }, { type: 'Electric vehicle', price: rates.EV, icon: Zap, desc: 'EV-friendly parking spaces' }, { type: 'Car', price: rates.Car, icon: Car, desc: 'Comfortable, convenient parking' }].map(p => <div className="price-card glass" key={p.type}><p.icon size={22} /><span>{p.type}</span><strong>{money(p.price)}<small>/ hour</small></strong><p>{p.desc}</p><button className="text-button" onClick={() => go('Find parking')}>Find a space <ArrowRight size={15} /></button></div>)}</div><p className="promo-hint"><Tag size={14} /> Try promo codes <b>WISE10</b> (10% off) or <b>LONGSTAY15</b> (15% off 4+ hours) at checkout.</p></section>
    <section className="section-block testimonials"><div className="section-heading"><div><span className="eyebrow">THE PARKWISE PROMISE</span><h2>A better arrival <em>starts here.</em></h2></div></div><ReviewDeck /></section></>

  const levels = slotsByLevel(slots)
  const findPage = <section className="section-block page-section"><PageHeading eyebrow={role === 'admin' ? 'OPERATIONS · SLOT CONTROL' : 'EXPLORE · SELECT · RESERVE'} title={role === 'admin' ? 'Manage parking' : 'Find your'} accent={role === 'admin' ? 'slots.' : 'space.'} desc={role === 'admin' ? 'Review live slot availability and take eligible spaces offline for maintenance.' : 'Search the floor plan and choose an available spot that works for your journey.'} />
    <div className="level-strip">{levels.map(l => <button key={l.level} className={levelFilter === l.level ? 'on' : ''} onClick={() => setLevelFilter(levelFilter === l.level ? 'All' : l.level)}><b>{l.level}</b><small>{l.free} of {l.total} free</small><i style={{ width: `${l.total ? l.free / l.total * 100 : 0}%` }} /></button>)}</div>
    <div className="filter-bar"><div className="search-box"><Search size={17} /><input aria-label="Search slots" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search slot, level or type..." /></div><select aria-label="Status filter" value={filter} onChange={e => setFilter(e.target.value)}><option>All</option><option>Available</option><option>Occupied</option><option>Reserved</option><option>Maintenance</option></select><select aria-label="Type filter" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}><option value="All">All types</option>{VEHICLE_TYPES.map(t => <option key={t}>{t}</option>)}</select><button className="button button-outline" onClick={() => { setSearch(''); setFilter('All'); setTypeFilter('All'); setLevelFilter('All') }}><SlidersHorizontal size={15} /> Clear filters</button></div>
    {role !== 'admin' && <div className="ai-pick panel"><div className="ai-pick-head"><Sparkles size={18} /><div><b>Recommend with AI</b><small>Tell us what you need — we’ll pick the best free slot.</small></div></div>
      <div className="ai-pick-form"><label className="form-label">Vehicle<select value={aiPlate || vehicles[0]?.plate || ''} onChange={e => setAiPlate(e.target.value)} disabled={!vehicles.length}>{vehicles.map(v => <option key={v.plate} value={v.plate}>{v.name} · {v.type}</option>)}{!vehicles.length && <option value="">No vehicles saved</option>}</select></label><label className="form-label">Duration<select value={aiHours} onChange={e => setAiHours(Number(e.target.value))}>{[1, 2, 3, 4, 6, 8].map(h => <option key={h} value={h}>{h} hour{h > 1 ? 's' : ''}</option>)}</select></label><label className="form-label ai-pref">Preference (optional)<input value={aiPref} maxLength={200} onChange={e => setAiPref(e.target.value)} placeholder="e.g. closest to the entrance, Level 2, quiet" onKeyDown={e => { if (e.key === 'Enter') runPick() }} /></label><button className="button button-light" onClick={runPick} disabled={aiBusy}>{aiBusy ? 'Thinking…' : <>Recommend <Sparkles size={15} /></>}</button></div>
      {aiPick && <motion.div className="ai-result" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}><div><b>Best match: {aiPick.slotId}</b><p>{aiPick.reason}</p><small>{aiPick.source === 'ai' ? 'Picked by PARKWISE AI' : 'Smart pick (AI unavailable — used built-in scoring)'}</small></div><div className="ai-result-actions"><button className="button button-outline compact" onClick={() => { setSelected(aiPick.slotId) }}>Show on map</button><button className="button button-light compact" onClick={() => openBooking(aiPick.slotId, aiPlate || vehicles[0]?.plate)}>Book it <ArrowRight size={15} /></button></div></motion.div>}</div>}
    <div className="panel">{renderMap(role === 'admin', filteredSlots)}</div></section>

  const bookingsPage = <section className="section-block page-section"><PageHeading eyebrow="YOUR PARKING ACTIVITY" title="My" accent="bookings." desc="Manage upcoming reservations and revisit your parking activity." /><div className="panel"><div className="panel-title"><h3>All reservations</h3><button className="text-button" onClick={exportBookings}><Download size={14} /> Export CSV</button></div><span className="muted-note">{bookings.length} records</span>{bookings.length ? bookings.map(b => <BookingRow key={b.id} booking={b} onCancel={cancel} onCheckout={checkOut} onExtend={extend} onReceipt={x => { setReceiptId(x.id); setModal('receipt') }} />) : <p className="empty-text">Your bookings will appear here.</p>}</div></section>
  const vehiclePage = <section className="section-block page-section"><PageHeading eyebrow="YOUR GARAGE" title="My" accent="vehicles." desc="Keep your vehicles ready for a faster booking experience." /><div className="vehicle-grid">{vehicles.map(v => <div className="vehicle-card glass" key={v.plate}><div className="vehicle-icon">{v.type === 'Bike' ? <Bike /> : <Car />}</div><span>{v.type}</span><h3>{v.name}</h3><p>{v.plate}</p><button className="text-button" onClick={() => removeVehicle(v)}><Trash2 size={14} /> Remove vehicle</button></div>)}<button className="add-vehicle" onClick={() => setModal('vehicle')}><Plus /><b>Add a vehicle</b><small>Car, bike or EV</small></button></div></section>
  const past = bookings.filter(b => b.status !== 'Confirmed')
  const historyPage = <section className="section-block page-section"><PageHeading eyebrow="YOUR JOURNEY LOG" title="History &" accent="receipts." desc="A simple record of completed and cancelled parking sessions. Open any receipt to view or download it." /><div className="panel">{past.length ? past.map(b => <BookingRow key={b.id} booking={b} onCancel={cancel} onReceipt={x => { setReceiptId(x.id); setModal('receipt') }} />) : <p className="empty-text">Completed sessions and receipts will appear here after checkout.</p>}</div></section>

  const briefingPanel = <div className="panel briefing"><div className="panel-title"><div><span className="eyebrow">AI OPERATIONS BRIEFING</span><h3>What should we do next?</h3></div><button className="button button-light compact" onClick={runBriefing} disabled={briefingBusy}>{briefingBusy ? 'Analysing…' : <>Generate briefing <Sparkles size={15} /></>}</button></div>{briefing ? <><pre className="briefing-text">{briefing.text}</pre><small className="muted-note">{briefing.source === 'ai' ? 'Generated by PARKWISE AI from live demo data.' : 'AI unavailable — summary computed locally.'}</small></> : <p className="empty-text">Generate a short, data-grounded summary of occupancy, bookings and suggested actions.</p>}</div>
  const usable = slots.filter(s => s.status !== 'maintenance').length || 1
  const inUse = slots.filter(s => s.status === 'occupied' || s.status === 'reserved').length
  const nonCancelled = bookings.filter(b => b.status !== 'Cancelled')
  const avgHours = nonCancelled.length ? nonCancelled.reduce((n, b) => n + b.hours, 0) / nonCancelled.length : 0
  const cancelRate = bookings.length ? Math.round(bookings.filter(b => b.status === 'Cancelled').length / bookings.length * 100) : 0
  const analyticsPage = <section className="section-block page-section"><PageHeading eyebrow="PERFORMANCE AT A GLANCE" title="Numbers that" accent="move." desc="Understand parking activity across your facility. KPIs are live; the weekly chart uses sample data." />
    <div className="stats-grid kpi-grid"><Stat label="Occupancy" value={`${Math.round(inUse / usable * 100)}%`} sub={`${inUse} of ${usable} usable slots`} icon={Activity} /><Stat label="Avg. booking length" value={`${avgHours.toFixed(1)} hr`} sub="Across non-cancelled bookings" icon={CalendarDays} delay={.06} /><Stat label="Cancellation rate" value={`${cancelRate}%`} sub={`${bookings.length} total bookings`} icon={X} delay={.12} /><Stat label="Completed revenue" value={money(revenue)} sub="Demo checkouts" icon={Wallet} delay={.18} /></div>
    <ErrorBoundary fallback={<p className="empty-text">Charts could not be displayed.</p>} label="Charts"><Suspense fallback={<div className="panel"><p className="empty-text">Loading charts…</p></div>}><Charts slots={slots} /></Suspense></ErrorBoundary>
    {briefingPanel}</section>
  const adminHome = <section className="section-block page-section"><PageHeading eyebrow="OPERATIONS CONSOLE" title="Run the" accent="facility." desc="Live view of every bay and booking. Select a slot on the plan to change its status, or manage reservations on the right." />
    <div className="stats-grid kpi-grid"><Stat label="Occupancy" value={`${Math.round(inUse / usable * 100)}%`} sub={`${inUse} of ${usable} usable slots`} icon={Activity} /><Stat label="Free slots" value={String(available)} sub={`${slots.filter(s => s.status === 'maintenance').length} under maintenance`} icon={ParkingCircle} delay={.06} /><Stat label="Active bookings" value={String(active)} sub={`${bookings.length} total on record`} icon={Ticket} delay={.12} /><Stat label="Completed revenue" value={money(revenue)} sub="Demo checkouts" icon={Wallet} delay={.18} /></div>
    <div className="admin-grid"><div className="panel">{renderMap(true)}</div><div className="panel"><div className="panel-title"><div><span className="eyebrow">LIVE</span><h3>Recent bookings</h3></div><button className="text-button" onClick={() => go('Booking management')}>View all <ArrowRight size={15} /></button></div>{bookings.length ? bookings.slice(0, 5).map(b => <BookingRow key={b.id} booking={b} onCancel={cancel} onCheckout={checkOut} onExtend={extend} onReceipt={x => { setReceiptId(x.id); setModal('receipt') }} />) : <p className="empty-text">No bookings yet.</p>}</div></div>
    {briefingPanel}</section>
  const adminBookings = <section className="section-block page-section"><PageHeading eyebrow="OPERATIONS CONTROL" title="Booking" accent="management." desc="Review reservations and complete demo checkouts." /><div className="panel"><div className="panel-title"><h3>All reservations</h3><button className="text-button" onClick={exportBookings}><Download size={14} /> Export CSV</button></div>{bookings.length ? bookings.map(b => <BookingRow key={b.id} booking={b} onCancel={cancel} onCheckout={checkOut} onExtend={extend} onReceipt={x => { setReceiptId(x.id); setModal('receipt') }} />) : <p className="empty-text">No bookings yet.</p>}</div></section>
  const usersPage = <section className="section-block page-section"><PageHeading eyebrow="CUSTOMER DIRECTORY" title="Users &" accent="vehicles." desc="Demo directory of registered customer vehicles." /><div className="panel">{vehicles.length ? vehicles.map(v => <div className="user-row" key={v.plate}><div className="avatar-mini">{v.name.slice(0, 1)}</div><div><b>{v.name}</b><small>{v.plate} · {v.type}</small></div><span className="status-pill">Registered</span></div>) : <p className="empty-text">No vehicles registered.</p>}</div></section>
  const settingsPage = <section className="section-block page-section"><PageHeading eyebrow="MAKE IT YOURS" title="Preferences &" accent="settings." desc="Adjust your PARKWISE demo experience." /><div className="panel settings-list">
    <div><div><b>Appearance</b><small>Choose your preferred interface theme.</small></div><button className="button button-outline" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} Switch to {theme === 'dark' ? 'light' : 'dark'}</button></div>
    <div><div><b>AI assistant</b><small>Status of the Groq-powered assistant (key is stored securely on the server).</small></div><div className="settings-ai"><span className={`status-pill ${aiOnline === false ? 'cancelled' : ''}`}>{aiOnline === null ? 'Not checked' : aiOnline ? 'Online' : 'Not configured'}</span><button className="button button-outline" onClick={checkAi}>Check status</button></div></div>
    <div><div><b>Notifications</b><small>Booking and parking updates are shown in-app.</small></div><span className="status-pill">Enabled</span></div>
    <div><div><b>Export</b><small>Download all bookings as a CSV file.</small></div><button className="button button-outline" onClick={exportBookings}><Download size={15} /> Export CSV</button></div>
    <div><div><b>Demo data</b><small>Restore sample parking slots, bookings and vehicles.</small></div><button className="button button-outline" onClick={() => { if (confirm('Reset PARKWISE demo data?')) { setSlots(initialSlots); setBookings(makeSeedBookings()); setVehicles(seedVehicles()); setSelected(null); setAiPick(null); notify('Demo data restored.') } }}>Reset demo</button></div></div></section>

  let content = page === 'Overview' ? (role === 'admin' ? adminHome : overview) : page === 'Find parking' || page === 'Slot management' ? findPage : page === 'My bookings' ? bookingsPage : page === 'Booking management' ? (role === 'admin' ? adminBookings : bookingsPage) : page === 'My vehicles' ? vehiclePage : page === 'History & receipts' ? historyPage : page === 'Analytics' ? analyticsPage : page === 'Users & vehicles' ? (role === 'admin' ? usersPage : overview) : settingsPage

  return <div className="app-shell"><div className="cursor-glow" onMouseMove={e => { const el = e.currentTarget; el.style.setProperty('--mx', `${e.clientX}px`); el.style.setProperty('--my', `${e.clientY}px`) }} />
    <header className="top-nav"><button className="hamburger" onClick={() => setMenu(true)} aria-label="Open menu"><Menu /></button><button className="brand" onClick={() => go('Overview')} aria-label="PARKWISE home"><Logo /></button><div className="nav-center"><span className="live-dot" /> SMART PARKING PLATFORM</div><div className="nav-right"><div className="role-switch" role="group" aria-label="Workspace role"><button className={role === 'customer' ? 'on' : ''} onClick={() => switchRole('customer')} aria-pressed={role === 'customer'}><Car size={14} /> Customer</button><button className={role === 'admin' ? 'on' : ''} onClick={() => switchRole('admin')} aria-pressed={role === 'admin'}><ShieldCheck size={14} /> Admin</button></div><button className="icon-button theme-toggle" onClick={toggleTheme} aria-label="Toggle theme"><AnimatePresence mode="wait" initial={false}><motion.span key={theme} className="theme-icon" initial={{ rotate: -90, scale: .4, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: 90, scale: .4, opacity: 0 }} transition={{ duration: .22 }}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</motion.span></AnimatePresence></button><button className="icon-button notification-button" onClick={() => setShowNotifications(v => !v)} aria-label="Show notifications" aria-expanded={showNotifications}><Bell size={17} />{notifications.length > 0 && <i />}</button><div className="profile-chip"><span>R</span><b>Ritthin</b><small>{role}</small></div></div></header>
    <AnimatePresence>{showNotifications && <><motion.div className="drawer-scrim notification-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowNotifications(false)} /><motion.aside className="notification-panel" data-lenis-prevent initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}><div className="notification-head"><b>Notifications</b><button className="text-button" onClick={() => { setNotifications([]); flash('Notifications cleared.') }}>Clear all</button><button className="icon-button" onClick={() => setShowNotifications(false)} aria-label="Close notifications"><X size={16} /></button></div>{notifications.length ? notifications.map((n, i) => <div className="notification-item" key={`${n}-${i}`}><span className="pulse" /><p>{n}</p></div>) : <p className="empty-text">You are all caught up.</p>}</motion.aside></>}</AnimatePresence>
    <AnimatePresence>{menu && <><motion.div className="drawer-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenu(false)} /><motion.aside className="drawer" data-lenis-prevent initial={{ x: -360 }} animate={{ x: 0 }} exit={{ x: -360 }} transition={{ type: 'spring', damping: 28, stiffness: 260 }}><div className="drawer-head"><div className="brand"><Logo /></div><button className="icon-button" onClick={() => setMenu(false)} aria-label="Close menu"><X /></button></div><div className="drawer-welcome"><span className="drawer-avatar">R</span><div><b>Welcome back, Ritthin</b><small>{role === 'admin' ? 'Administrator workspace' : 'Customer workspace'}</small></div></div><div className="drawer-search"><Search size={15} /><input ref={menuSearchRef} aria-label="Search menu" placeholder="Search menu..." value={menuSearch} onChange={e => setMenuSearch(e.target.value)} /><kbd>Ctrl K</kbd></div><div className="drawer-label">WORKSPACE</div>{navItems.map(n => <button key={n.name} className={`drawer-link ${page === n.name ? 'active' : ''}`} onClick={() => go(n.name)}><n.icon size={18} />{n.name}<ChevronRight size={15} /></button>)}{!navItems.length && <p className="drawer-no-results">No matching pages found.</p>}<div className="drawer-label">QUICK ACTIONS</div><div className="drawer-quick"><button onClick={() => go('Find parking')}><MapPin size={16} />Find a spot</button><button onClick={() => { setMenu(false); setModal('vehicle') }}><Plus size={16} />Add vehicle</button><button onClick={() => go(role === 'admin' ? 'Booking management' : 'My bookings')}><Ticket size={16} />Bookings</button><button onClick={() => { setMenu(false); exportBookings() }}><ArrowDownRight size={16} />Export CSV</button><button onClick={() => { setMenu(false); setAssistantOpen(true) }}><Bot size={16} />Ask AI</button></div><div className="drawer-divider" /><div className="drawer-label">PREFERENCES & ACCOUNT</div><button className="drawer-link" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}Switch to {theme === 'dark' ? 'light' : 'dark'} theme<ChevronRight size={15} /></button><button className="drawer-link" onClick={() => go('Settings')}><Settings size={18} />Settings<ChevronRight size={15} /></button><button className="drawer-link" onClick={() => switchRole(role === 'customer' ? 'admin' : 'customer')}><ShieldCheck size={18} />{role === 'customer' ? 'Switch to admin' : 'Switch to customer'}<ChevronRight size={15} /></button><div className="drawer-bottom"><div className="drawer-status"><span className="pulse" /> Demo environment active</div><small>Version 1.2.0 · PARKWISE</small></div></motion.aside></>}</AnimatePresence>
    <main className="main-content"><div className="breadcrumb"><span>Workspace</span><ChevronRight size={13} /><b>{page}</b><div className="breadcrumb-right"><span className="pulse" /> All systems normal</div></div>{role === 'admin' && <div className="admin-banner"><ShieldCheck size={17} /> Admin workspace <span>Demo controls enabled</span><button onClick={() => switchRole('customer')}>Return to customer view</button></div>}{content}</main>
    <footer className="footer"><div className="footer-brand"><Logo /><small>Make room for what matters.</small></div><div className="footer-links"><button onClick={() => go('Find parking')}>Find parking</button><button onClick={() => go('Analytics')}>Platform</button><button onClick={() => go('Settings')}>Settings</button><button onClick={() => setAssistantOpen(true)}>Help centre</button></div><div className="footer-bottom"><span>© 2026 PARKWISE. Built for better journeys.</span><span>DEMO MODE · NO REAL PAYMENTS</span></div></footer>
    <AnimatePresence>{modal && <motion.div className="modal-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={e => { if (e.target === e.currentTarget) setModal(null) }}><motion.div className="modal-card" role="dialog" aria-modal="true" data-lenis-prevent initial={{ opacity: 0, y: 22, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }}><button className="modal-close icon-button" onClick={() => setModal(null)} aria-label="Close"><X /></button>
      {modal === 'booking' ? <><span className="eyebrow">RESERVE YOUR SPACE</span><h2>Make it <em>official.</em></h2><p className="modal-sub">A few details and your parking spot is secured.</p>
        <label className="form-label">Selected parking slot<input readOnly value={selectedSlot ? `${selectedSlot.id} · ${selectedSlot.type} · ${selectedSlot.level}` : ''} /></label>
        {bookable.length ? <label className="form-label">Choose vehicle<select value={chosenVehicle?.plate || ''} onChange={e => setVehiclePlate(e.target.value)}>{bookable.map(v => <option value={v.plate} key={v.plate}>{v.name} · {v.plate}</option>)}</select></label> : <div className="inline-warning">None of your saved vehicles fit a {selectedSlot?.type || ''} slot. <button className="text-button" onClick={() => setModal('vehicle')}>Add a vehicle</button></div>}
        <label className="form-label">Arrival date<input type="date" min={localDate()} value={arrival} onChange={e => setArrival(e.target.value)} /></label>
        <label className="form-label">Expected duration<select value={duration} onChange={e => setDuration(Number(e.target.value))}>{[1, 2, 3, 4, 6, 8].map(h => <option value={h} key={h}>{h} hour{h > 1 ? 's' : ''}</option>)}</select></label>
        <label className="form-label">Promo code (optional)<input value={promo} maxLength={16} onChange={e => setPromo(e.target.value.toUpperCase())} placeholder="WISE10" />{promo && price && (price.error ? <small className="promo-msg bad">{price.error}</small> : <small className="promo-msg good">{PROMOS[price.promo]?.label} applied</small>)}</label>
        <div className="estimate"><span>{price?.discount ? <>Estimated demo total <s>{money(price.subtotal)}</s></> : 'Estimated demo total'}</span><b>{money(price?.total ?? 0)}</b></div>
        <button className="button button-light full" onClick={book} disabled={!chosenVehicle}>Confirm reservation <ArrowRight size={16} /></button><small className="fine-print">Demo booking only. No payment will be collected.</small></>
      : modal === 'vehicle' ? <><span className="eyebrow">YOUR GARAGE</span><h2>Add a <em>vehicle.</em></h2><p className="modal-sub">Save your vehicle details for faster bookings.</p><VehicleForm onSave={v => { if (vehicles.some(x => x.plate === v.plate)) return notify('That registration is already added.'); setVehicles(old => [...old, v]); setModal(null); notify('Vehicle added to your garage.') }} onInvalid={notify} /></>
      : receiptBooking ? <><div className="receipt-icon"><QrCode size={28} /></div><span className="eyebrow">{receiptBooking.status === 'Confirmed' ? 'RESERVATION CONFIRMED' : receiptBooking.status === 'Completed' ? 'PARKING RECEIPT' : 'BOOKING CANCELLED'}</span><h2>{receiptBooking.status === 'Confirmed' ? <>Your space is <em>waiting.</em></> : receiptBooking.status === 'Completed' ? <>Thanks for <em>parking.</em></> : <>Booking <em>cancelled.</em></>}</h2><p className="modal-sub">Your demo booking pass is ready.</p><div className="fake-qr"><div className="qr-pattern">PW</div></div><div className="receipt-details"><span>Booking reference</span><b>{receiptBooking.id}</b><span>Parking slot</span><b>{receiptBooking.slot} · {receiptBooking.type}</b><span>Date · duration</span><b>{receiptBooking.date} · {receiptBooking.hours} hr</b><span>Vehicle</span><b>{receiptBooking.vehicle}</b>{!!receiptBooking.discount && <><span>Promo {receiptBooking.promo}</span><b>−{money(receiptBooking.discount)}</b></>}<span>{receiptBooking.status === 'Confirmed' ? 'Amount due at facility' : 'Amount'}</span><b>{money(receiptBooking.amount)}</b></div><div className="receipt-actions"><button className="button button-outline" onClick={() => downloadReceipt(receiptBooking)}><Download size={15} /> Download</button><button className="button button-light" onClick={() => setModal(null)}>Done <Check size={16} /></button></div><small className="fine-print">QR visual is a demo pass, not a scannable credential.</small></>
      : <p className="empty-text">Receipt not found.</p>}</motion.div></motion.div>}</AnimatePresence>
    <Assistant ctx={aiCtx} open={assistantOpen} onOpen={() => setAssistantOpen(true)} onClose={() => setAssistantOpen(false)} />
    <div aria-live="polite">{<AnimatePresence>{toast && <motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}><Check size={17} />{toast}</motion.div>}</AnimatePresence>}</div>
  </div>
}

function PageHeading({ eyebrow, title, accent, desc }: { eyebrow: string; title: string; accent: string; desc: string }) { return <div className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title} <em>{accent}</em></h1><p>{desc}</p></div> }

function BookingRow({ booking, onCancel, onCheckout, onExtend, onReceipt }: { booking: Booking; onCancel: (b: Booking) => void; onCheckout?: (b: Booking) => void; onExtend?: (b: Booking) => void; onReceipt?: (b: Booking) => void }) {
  return <div className="booking-row"><div className="booking-icon"><Car size={18} /></div><div className="booking-main"><b>{booking.slot} <span>·</span> {booking.id}</b><small>{booking.date} · {booking.hours} hr · {booking.vehicle}{booking.promo ? ` · ${booking.promo}` : ''}</small></div><div className="booking-end"><strong>{money(booking.amount)}</strong><span className={`status-pill ${booking.status.toLowerCase()}`}>{booking.status}</span></div>
    <div className="booking-actions">{onReceipt && <button className="mini-action" onClick={() => onReceipt(booking)}><Receipt size={10} /> Receipt</button>}{booking.status === 'Confirmed' && <>{onExtend && <button className="mini-action" onClick={() => onExtend(booking)}>+1 hr</button>}{onCheckout && <button className="mini-action" onClick={() => onCheckout(booking)}>Check out</button>}<button className="mini-action cancel" onClick={() => onCancel(booking)}>Cancel</button></>}</div></div>
}

function VehicleForm({ onSave, onInvalid }: { onSave: (v: Vehicle) => void; onInvalid: (m: string) => void }) {
  const [name, setName] = useState(''); const [plate, setPlate] = useState(''); const [type, setType] = useState<VehicleType>('Car')
  return <form onSubmit={e => { e.preventDefault(); const p = normalizePlate(plate); if (!name.trim()) return onInvalid('Give your vehicle a name.'); if (!validPlate(p)) return onInvalid('Enter a valid registration, e.g. TN 01 AB 1234.'); onSave({ name: name.trim().slice(0, 30), plate: p, type }) }}>
    <label className="form-label">Vehicle name<input required maxLength={30} value={name} onChange={e => setName(e.target.value)} placeholder="My daily driver" /></label>
    <label className="form-label">Registration number<input required maxLength={20} value={plate} onChange={e => setPlate(e.target.value)} placeholder="TN 00 AB 0000" /></label>
    <label className="form-label">Vehicle type<select value={type} onChange={e => setType(e.target.value as VehicleType)}>{VEHICLE_TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
    <button className="button button-light full" type="submit">Save vehicle <Check size={16} /></button></form>
}
export default App
