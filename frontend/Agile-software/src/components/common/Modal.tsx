// Shared accessible modal shell, with focus kept inside while open.
import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface Props {
  title: string; onClose: () => void; children: ReactNode; labelledBy: string
  subtitle?: string; busy?: boolean
}

export default function Modal({ title, onClose, children, labelledBy, subtitle, busy = false }: Props) {
  const panel = useRef<HTMLElement>(null)
  const close = useRef(onClose)
  const working = useRef(busy)
  useEffect(() => { close.current = onClose; working.current = busy }, [onClose, busy])
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const current = panel.current
    current?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !working.current) close.current()
      if (event.key !== 'Tab' || !current) return
      const controls = Array.from(current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled):not([type=hidden]):not([hidden]), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]'))
        .filter((element) => element.getClientRects().length > 0)
      const first = controls[0], last = controls.at(-1)
      if (!first || !last) { event.preventDefault(); current.focus(); return }
      if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement as HTMLElement))) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !controls.includes(document.activeElement as HTMLElement))) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', keydown)
    return () => { document.removeEventListener('keydown', keydown); previous?.focus() }
  }, [])
  return <div className="modal-backdrop" onMouseDown={(event) => {
    if (!busy && event.target === event.currentTarget) onClose()
  }}>
    <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1} ref={panel}>
      <header className="modal-header">
        <div><h2 id={labelledBy}>{title}</h2>{subtitle && <p className="modal-subtitle">{subtitle}</p>}</div>
        <button type="button" className="icon-button" disabled={busy} onClick={onClose} aria-label={`Close ${title} dialog`}><X size={19}/></button>
      </header>
      {children}
    </section>
  </div>
}
