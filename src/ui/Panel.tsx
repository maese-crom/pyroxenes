import type { ReactNode } from 'react'
import { l10n } from '../core/i18n'
import type { Skin } from '../core/prefs'
import { IcBack, IcChevronLeft, IcClose } from './icons'

const S = l10n({ es: { close: 'Cerrar', back: 'Atrás' }, en: { close: 'Close', back: 'Back' } })

/** Pantalla secundaria: completa en móvil, panel lateral en WhatsApp Web. */
export function Panel({ skin, title, onClose, children, className }: { skin: Skin; title: string; onClose: () => void; children: ReactNode; className?: string }) {
  return (
    <aside className={`panel ${skin === 'web' ? 'drawer' : 'screen'} ${className ?? ''}`}>
      <header className="panel-head">
        <button className="ic" onClick={onClose} aria-label={skin === 'web' ? S().close : S().back}>
          {skin === 'web' ? <IcClose /> : skin === 'ios' ? <IcChevronLeft size={34} /> : <IcBack />}
        </button>
        <span className="panel-title">{title}</span>
      </header>
      <div className="panel-body">{children}</div>
    </aside>
  )
}
