import { useEffect } from 'react'

export interface MenuItem {
  label: string
  onClick: () => void
  danger?: boolean
}

/** Menú desplegable de "⋮", anclado arriba a la derecha de su contenedor. */
export function Menu({ items, onClose, className }: { items: MenuItem[]; onClose: () => void; className?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <>
      <div className="menu-scrim" onClick={onClose} />
      <ul className={`menu ${className ?? ''}`} role="menu">
        {items.map((it) => (
          <li key={it.label} role="none">
            <button
              role="menuitem"
              className={it.danger ? 'danger' : undefined}
              onClick={() => {
                onClose()
                it.onClick()
              }}
            >
              {it.label}
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
