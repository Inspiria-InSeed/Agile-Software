// Shared accessible modal shell handles labeling, backdrop, and close behavior.
import type { ReactNode } from 'react'
import { X } from 'lucide-react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  labelledBy: string
  subtitle?: string
}

export default function Modal({ title, onClose, children, labelledBy, subtitle }: Props) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <header className="modal-header">
          <div><h2 id={labelledBy}>{title}</h2>{subtitle && <p className="modal-subtitle">{subtitle}</p>}</div>
          <button className="icon-button" type="button" onClick={onClose} aria-label={`Close ${title} dialog`}><X size={19} /></button>
        </header>
        {children}
      </section>
    </div>
  )
}
