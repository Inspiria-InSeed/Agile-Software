// Reusable row menu closes on outside interaction and dispatches the selected action.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'

interface Props {
  label: string
  actions: { label: string; onSelect: () => void; danger?: boolean; icon?: ReactNode }[]
}

export default function ActionMenu({ label, actions }: Props) {
  const menuId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const closeOtherMenus = (event: Event) => {
      if (event instanceof CustomEvent && event.detail !== menuId) setOpen(false)
    }
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    window.addEventListener('agile-action-menu-open', closeOtherMenus)
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => {
      window.removeEventListener('agile-action-menu-open', closeOtherMenus)
      document.removeEventListener('pointerdown', closeOnOutsideClick)
    }
  }, [menuId])

  function toggle() {
    if (!open) window.dispatchEvent(new CustomEvent('agile-action-menu-open', { detail: menuId }))
    setOpen((value) => !value)
  }

  return (
    <div className="action-menu" ref={rootRef}>
      <button type="button" className="icon-button" aria-label={label} aria-expanded={open} aria-haspopup="menu" onClick={toggle}>
        <MoreHorizontal size={20} />
      </button>
      {open && (
        <div className="action-menu-popover" role="menu">
          {actions.map((action) => (
            <button type="button" role="menuitem" className={action.danger ? 'danger-text' : ''} key={action.label} onClick={() => { setOpen(false); action.onSelect() }}>
              {action.icon}{action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
