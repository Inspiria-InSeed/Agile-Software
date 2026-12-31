// Shared accessible modal shell handles labeling, backdrop, and close behavior.
import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  labelledBy: string
  subtitle?: string
  className?: string
  busy?: boolean
}

export default function Modal({ title, onClose, children, labelledBy, subtitle, className, busy }: Props) {
  const dialogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const closeButton = dialogRef.current?.querySelector<HTMLButtonElement>('[data-modal-close]')
    closeButton?.focus()
    const closeOnEscape = (event: KeyboardEvent) => {
      if (!busy && event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      previouslyFocused?.focus()
    }
  }, [onClose, busy])

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (!busy && event.target === event.currentTarget) onClose()
    }}>
      <section className={`modal-card${className ? ` ${className}` : ''}`} ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <header className="modal-header">
          <div><h2 id={labelledBy}>{title}</h2>{subtitle && <p className="modal-subtitle">{subtitle}</p>}</div>
          <button className="icon-button" data-modal-close disabled={busy} type="button" onClick={onClose} aria-label={`Close ${title} dialog`}><X size={19} /></button>
        </header>
        {children}
      </section>
    </div>
  )
}
