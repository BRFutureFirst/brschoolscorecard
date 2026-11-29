import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GLOSSARY } from '../lib/glossary.js'

const canHover = () => typeof matchMedia !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches

/**
 * A term with a plain-English definition: hover or focus on desktop, tap on touch screens.
 *   <MetricTooltip term="SGP">mSGP</MetricTooltip>
 */
export default function MetricTooltip({ term, children }) {
  const entry = GLOSSARY[term]
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const btn = useRef(null)
  const tip = useRef(null)
  const pressing = useRef(false)
  const id = useId()

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(300, window.innerWidth - 32)
    const left = Math.min(Math.max(16, r.left + r.width / 2 - width / 2), window.innerWidth - 16 - width)
    const h = tip.current?.offsetHeight ?? 120
    const above = r.bottom + 8 + h > window.innerHeight && r.top - 8 - h > 0
    setPos({ left, width, top: above ? r.top - 8 - h : r.bottom + 8 })
  }, [])
  useLayoutEffect(() => { if (open) place() }, [open, place])
  useEffect(() => {
    if (!open) return undefined
    const close = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return
      if (e.type === 'pointerdown' && (btn.current?.contains(e.target) || tip.current?.contains(e.target))) return
      setOpen(false)
    }
    const reflow = () => place()
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    window.addEventListener('scroll', reflow, true)
    window.addEventListener('resize', reflow)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
      window.removeEventListener('scroll', reflow, true)
      window.removeEventListener('resize', reflow)
    }
  }, [open, place])

  if (!entry) return children ?? term
  return (
    <>
      <button ref={btn} type="button" className="term" aria-describedby={open ? id : undefined} aria-expanded={open}
        onMouseEnter={() => canHover() && setOpen(true)} onMouseLeave={() => canHover() && setOpen(false)}
        onPointerDown={() => { pressing.current = true }}
        // Keyboard focus opens it; a tap or click is handled by onClick alone (focus fires first on touch).
        onFocus={() => { if (!pressing.current) setOpen(true) }} onBlur={() => setOpen(false)}
        onClick={(e) => { e.stopPropagation(); pressing.current = false; setOpen((o) => (canHover() ? true : !o)) }}>
        {children ?? entry.title}
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" className="term-icon">
          <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 7v4.5M8 4.6v.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      {open && createPortal(
        <div ref={tip} id={id} role="tooltip" className="term-tip"
          style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, width: pos?.width ?? 300 }}>
          <div className="font-semibold mb-0.5">{entry.title}</div>
          <div>{entry.text}</div>
        </div>,
        document.body,
      )}
    </>
  )
}
