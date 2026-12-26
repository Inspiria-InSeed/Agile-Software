import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'

interface Props {
  label: string
  actions: { label: string; onSelect: () => void; danger?: boolean; icon?: ReactNode }[]
}

export default function ActionMenu({ label, actions }: Props) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [above, setAbove] = useState(false)

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function toggle() {
    const rect = trigger.current?.getBoundingClientRect()
    if (rect) setAbove(window.innerHeight - rect.bottom < 124 && rect.top > 180)
    setOpen(!open)
  }

  return (
    <div
      ref={root}
      className="action-menu"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          setOpen(false)
          trigger.current?.focus()
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="icon-button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={toggle}
      >
        <MoreHorizontal size={20} />
      </button>
      {open && (
        <div id={id} className={above ? 'action-menu-popover above' : 'action-menu-popover'}>
          {actions.map((action) => (
            <button
              type="button"
              className={action.danger ? 'danger-text' : ''}
              key={action.label}
              onClick={() => {
                trigger.current?.focus()
                setOpen(false)
                action.onSelect()
              }}
            >
              {action.icon}{action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
