import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bot, Send, Sparkles, X } from 'lucide-react'
import { aiChat, aiStatus, type AiContext, type ChatMessage } from '../lib/ai'

const SUGGESTIONS = ['Which levels have the most free spots?', 'What does an EV spot cost for 3 hours?', 'Summarise my bookings', 'Where should I park a bike?']

export default function Assistant({ ctx, open, onOpen, onClose }: { ctx: AiContext; open: boolean; onOpen: () => void; onClose: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [configured, setConfigured] = useState<boolean | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const ctxRef = useRef(ctx); ctxRef.current = ctx

  useEffect(() => { if (open && configured === null) aiStatus().then(setConfigured) }, [open, configured])
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [messages, busy])
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 150) }, [open])

  const send = async (text: string) => {
    const content = text.trim().slice(0, 800)
    if (!content || busy) return
    const next: ChatMessage[] = [...messages, { role: 'user', content }]
    setMessages(next); setInput(''); setBusy(true)
    try {
      const reply = await aiChat(next, ctxRef.current)
      setMessages(m => [...m, { role: 'assistant', content: reply }])
    } catch (e) {
      setMessages(m => [...m, { role: 'assistant', content: `⚠ ${(e as Error).message}` }])
    } finally { setBusy(false) }
  }

  return (
    <>
      {!open && <button className="assistant-fab" onClick={onOpen} aria-label="Open AI assistant"><Bot size={20} /><span>Ask AI</span></button>}
      <AnimatePresence>
        {open && (
          <motion.section className="assistant-panel" role="dialog" aria-label="PARKWISE AI assistant" data-lenis-prevent
            initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16 }}>
            <header>
              <div><b><Sparkles size={14} /> PARKWISE Assistant</b><small>{configured === false ? 'AI offline — key not configured' : 'Powered by Groq · demo data only'}</small></div>
              <button className="icon-button" onClick={onClose} aria-label="Close assistant"><X size={16} /></button>
            </header>
            <div className="assistant-body">
              {!messages.length && (
                <div className="assistant-empty">
                  <p>Ask about availability, pricing or your bookings. I only use the demo facility data on screen.</p>
                  <div className="chips">{SUGGESTIONS.map(s => <button key={s} onClick={() => send(s)} disabled={configured === false}>{s}</button>)}</div>
                </div>
              )}
              {messages.map((m, i) => <div key={i} className={`bubble ${m.role}`}>{m.content}</div>)}
              {busy && <div className="bubble assistant typing" aria-live="polite"><i /><i /><i /></div>}
              {configured === false && <div className="bubble assistant">⚠ The AI service isn't configured. Add <code>GROQ_API_KEY</code> in your Vercel project's Environment Variables and redeploy.</div>}
              <div ref={endRef} />
            </div>
            <form onSubmit={e => { e.preventDefault(); send(input) }}>
              <input ref={inputRef} value={input} onChange={e => setInput(e.target.value)} maxLength={800} placeholder="Ask PARKWISE…" aria-label="Message" />
              <button className="button button-light" type="submit" disabled={busy || !input.trim()} aria-label="Send"><Send size={15} /></button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  )
}
