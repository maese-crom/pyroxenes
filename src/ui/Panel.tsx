import type { ReactNode } from 'react'
import type { Skin } from '../core/prefs'
import { IcBack, IcChevronLeft, IcClose } from './icons'

/** Pantalla secundaria: completa en móvil, panel lateral en WhatsApp Web. */
export function Panel({ skin, title, onClose, children, className }: { skin: Skin; title: string; onClose: () => void; children: ReactNode; className?: string }) {
  return (
    <aside className={`panel ${skin === 'web' ? 'drawer' : 'screen'} ${className ?? ''}`}>
      <header className="panel-head">
        <button className="ic" onClick={onClose} aria-label={skin === 'web' ? 'Cerrar' : 'Atrás'}>
          {skin === 'web' ? <IcClose /> : skin === 'ios' ? <IcChevronLeft size={34} /> : <IcBack />}
        </button>
        <span className="panel-title">{title}</span>
      </header>
      <div className="panel-body">{children}</div>
    </aside>
  )
}
