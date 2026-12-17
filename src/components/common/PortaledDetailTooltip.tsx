import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  computeAnchoredPanelPosition,
  type AnchorAlign,
  type AnchorSide,
} from './anchoredPortalPosition'

type Props = {
  label: string
  children: ReactNode
  align?: AnchorAlign
  side?: AnchorSide
  className?: string
  panelClassName?: string
  trigger: ReactNode
}

/** Hover, focus, and tap tooltip portaled to document.body (not clipped by overflow ancestors). */
export function PortaledDetailTooltip({
  label,
  children,
  align = 'start',
  side = 'bottom',
  className = '',
  panelClassName = '',
  trigger,
}: Props) {
  const rootRef = useRef<HTMLSpanElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hoverShell = useRef(false)
  const [open, setOpen] = useState(false)
  const [panelPos, setPanelPos] = useState<{ top: number; left: number } | null>(null)
  const [coarsePointer, setCoarsePointer] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(hover: none), (pointer: coarse)')
    const update = () => setCoarsePointer(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  function clearCloseTimer() {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }

  function scheduleClose() {
    clearCloseTimer()
    closeTimer.current = setTimeout(() => {
      if (!hoverShell.current) setOpen(false)
    }, 120)
  }

  function show() {
    clearCloseTimer()
    setOpen(true)
  }

  useEffect(() => {
    if (!open || !coarsePointer) return
    function onDoc(e: MouseEvent) {
      const root = rootRef.current
      const panel = panelRef.current
      const t = e.target as Node
      if (root?.contains(t) || panel?.contains(t)) return
      setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, coarsePointer])

  useLayoutEffect(() => {
    if (!open) {
      setPanelPos(null)
      return
    }

    function update() {
      const anchor = rootRef.current
      const panel = panelRef.current
      if (!anchor || !panel) return
      const rect = anchor.getBoundingClientRect()
      const pos = computeAnchoredPanelPosition(rect, panel.offsetWidth, panel.offsetHeight, {
        align,
        side,
      })
      setPanelPos({ top: pos.top, left: pos.left })
    }

    update()
    const raf = requestAnimationFrame(update)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, align, side, children])

  const panel =
    open && typeof document !== 'undefined' ? (
      <div
        ref={panelRef}
        id={panelId}
        role="tooltip"
        aria-label={label}
        className={`fixed z-[200] w-[min(22rem,calc(100vw-2rem))] max-h-[min(24rem,calc(100vh-1rem))] overflow-y-auto rounded-lg border border-white/12 bg-[#121820] px-3 py-2.5 text-left text-[12px] leading-relaxed font-normal normal-case tracking-normal text-white/85 shadow-xl ${panelClassName}`}
        style={
          panelPos
            ? { top: panelPos.top, left: panelPos.left }
            : { top: -9999, left: -9999, visibility: 'hidden' as const }
        }
        onMouseEnter={() => {
          hoverShell.current = true
          clearCloseTimer()
        }}
        onMouseLeave={() => {
          hoverShell.current = false
          if (!coarsePointer) scheduleClose()
        }}
      >
        {children}
      </div>
    ) : null

  return (
    <>
      <span
        ref={rootRef}
        className={`relative inline-flex shrink-0 align-middle ${className}`}
        onMouseEnter={() => {
          if (!coarsePointer) show()
        }}
        onMouseLeave={() => {
          if (!coarsePointer) scheduleClose()
        }}
        onFocusCapture={() => show()}
        onBlurCapture={(e) => {
          const next = e.relatedTarget as Node | null
          if (panelRef.current?.contains(next) || rootRef.current?.contains(next)) return
          if (!coarsePointer) scheduleClose()
        }}
      >
        <button
          type="button"
          className="inline-flex items-center justify-center text-sky-300/80 transition hover:text-sky-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
          aria-label={label}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={(e) => {
            e.stopPropagation()
            if (coarsePointer) setOpen((v) => !v)
          }}
        >
          {trigger}
        </button>
      </span>
      {panel ? createPortal(panel, document.body) : null}
    </>
  )
}