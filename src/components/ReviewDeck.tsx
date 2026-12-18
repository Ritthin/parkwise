import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Quote } from 'lucide-react'

const REVIEWS = [
  { q: 'I can plan my arrival instead of driving around hoping for a space.', n: 'Aarav M.', r: 'Daily commuter' },
  { q: 'The booking flow is clear. I know where I am going before I leave.', n: 'Priya S.', r: 'Weekend traveller' },
  { q: 'Having availability and pricing together makes parking feel simple.', n: 'Karthik R.', r: 'City resident' },
  { q: 'The AI pick saved me ten minutes on a Friday evening. Genuinely useful.', n: 'Meera N.', r: 'Office-goer' },
  { q: 'Receipts, extensions and promo codes in one place. No more guesswork.', n: 'Vikram S.', r: 'Frequent visitor' },
]

export default function ReviewDeck() {
  const [active, setActive] = useState(0)
  const [hover, setHover] = useState(false)
  const n = REVIEWS.length
  const next = () => setActive(a => (a + 1) % n)
  const prev = () => setActive(a => (a - 1 + n) % n)
  useEffect(() => {
    if (hover) return
    const t = window.setInterval(next, 5000)
    return () => window.clearInterval(t)
  }, [hover])

  return (
    <div className="deck-layout" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="deck-copy">
        <div className="deck-score"><strong>4.9</strong><span className="stars">★★★★★</span><small>from happy drivers</small></div>
        <p>Drag the top card, or use the arrows, to flip through what drivers say.</p>
        <div className="deck-controls">
          <button className="icon-button" onClick={prev} aria-label="Previous review"><ChevronLeft size={18} /></button>
          <span>{String(active + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}</span>
          <button className="icon-button" onClick={next} aria-label="Next review"><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="deck" aria-roledescription="carousel" aria-label="Customer reviews">
        {REVIEWS.map((c, i) => {
          const k = (i - active + n) % n
          const visible = k < 3
          return (
            <motion.article
              key={c.n}
              className={`deck-card ${k > 0 ? 'back' : ''}`}
              style={{ zIndex: n - k, pointerEvents: k === 0 ? 'auto' : 'none' }}
              initial={false}
              animate={{ scale: 1 - k * 0.06, y: k * 24, rotate: k === 0 ? 0 : k % 2 ? 2.4 : -2.4, opacity: visible ? 1 : 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 26 }}
              drag={k === 0 ? 'x' : false}
              dragSnapToOrigin
              dragElastic={0.6}
              whileDrag={{ cursor: 'grabbing', rotate: 3 }}
              onDragEnd={(_, info) => { if (Math.abs(info.offset.x) > 110) (info.offset.x < 0 ? next : prev)() }}
              aria-hidden={k !== 0}
            >
              <Quote size={26} className="deck-quote" />
              <p>{c.q}</p>
              <footer><span className="deck-avatar">{c.n[0]}</span><div><b>{c.n}</b><small>{c.r}</small></div><span className="stars">★★★★★</span></footer>
            </motion.article>
          )
        })}
      </div>
    </div>
  )
}
