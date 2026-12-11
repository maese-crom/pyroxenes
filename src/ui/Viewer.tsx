import { useEffect, useMemo, useRef, useState } from 'react'
import { emitChatAction } from '../core/chatEvents'
import type { ChatData } from '../core/chatStore'
import { fullDateTime } from '../core/dates'
import { l10n } from '../core/i18n'
import { useMediaUrl } from '../core/mediaStore'
import { back, chatPath, go } from '../core/router'
import type { Msg } from '../core/types'
import { Avatar } from './Avatar'
import { IcBack, IcChat, IcChevronLeft, IcChevronRight, IcClose, IcDownload } from './icons'

const S = l10n({
  es: { you: 'Tú', back: 'Atrás', goToMsg: 'Ir al mensaje', download: 'Descargar', close: 'Cerrar', previous: 'Anterior', next: 'Siguiente' },
  en: { you: 'You', back: 'Back', goToMsg: 'Go to message', download: 'Download', close: 'Close', previous: 'Previous', next: 'Next' },
})

/** Visor a pantalla completa de fotos y vídeos, con deslizamiento entre ellos. */
export function Viewer({ data, msgId, web }: { data: ChatData; msgId: number; web: boolean }) {
  const { chat, messages } = data
  const list = useMemo(() => messages.filter((m) => (m.kind === 'image' || m.kind === 'video' || m.kind === 'gif') && m.file), [messages])
  const idx = Math.max(0, list.findIndex((m) => m.id === msgId))
  const m: Msg | undefined = list[idx]
  const url = useMediaUrl(chat.id, m?.file, 'full')
  const [zoom, setZoom] = useState(false)
  const touch = useRef<{ x: number; y: number } | null>(null)

  const close = () => back(chatPath(chat.id))
  const show = (i: number) => {
    const n = list[i]
    if (n) {
      setZoom(false)
      go(chatPath(chat.id, `ver/${n.id}`), true)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back(chatPath(chat.id))
      if (e.key === 'ArrowLeft') document.getElementById('viewer-prev')?.click()
      if (e.key === 'ArrowRight') document.getElementById('viewer-next')?.click()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [chat.id])

  if (!m) return null
  const mine = m.author === chat.me
  const t = S()
  const who = mine ? t.you : (m.author ?? '')
  const isVideo = m.kind !== 'image'

  return (
    <div
      className="viewer"
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const s = touch.current
        touch.current = null
        if (!s || zoom) return
        const dx = e.changedTouches[0].clientX - s.x
        const dy = e.changedTouches[0].clientY - s.y
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) show(dx < 0 ? idx + 1 : idx - 1)
        else if (dy > 110 && Math.abs(dy) > Math.abs(dx)) close()
      }}
    >
      <header className="viewer-head">
        {!web && (
          <button className="ic" onClick={close} aria-label={t.back}>
            <IcBack />
          </button>
        )}
        <Avatar blob={mine ? chat.myAvatar : chat.avatar} size={40} />
        <span className="viewer-who">
          <span className="viewer-name">{who}</span>
          <span className="viewer-date">{fullDateTime(m.ts)}</span>
        </span>
        <span className="viewer-actions">
          <button
            className="ic"
            onClick={() => {
              close()
              setTimeout(() => emitChatAction(chat.id, { type: 'jump', msgId: m.id }), 80)
            }}
            aria-label={t.goToMsg}
            title={t.goToMsg}
          >
            <IcChat size={22} />
          </button>
          {url && (
            <a className="ic" href={url} download={m.file} aria-label={t.download} title={t.download}>
              <IcDownload size={22} />
            </a>
          )}
          {web && (
            <button className="ic" onClick={close} aria-label={t.close} title={t.close}>
              <IcClose />
            </button>
          )}
        </span>
      </header>
      <div className="viewer-stage" onClick={(e) => e.target === e.currentTarget && web && close()}>
        {url &&
          (isVideo ? (
            <video key={url} src={url} controls autoPlay playsInline loop={m.kind === 'gif'} muted={m.kind === 'gif'} />
          ) : (
            <img src={url} alt="" className={zoom ? 'zoom' : ''} onDoubleClick={() => setZoom((z) => !z)} draggable={false} />
          ))}
        {idx > 0 && (
          <button id="viewer-prev" className="viewer-nav prev" onClick={() => show(idx - 1)} aria-label={t.previous}>
            <IcChevronLeft size={32} />
          </button>
        )}
        {idx < list.length - 1 && (
          <button id="viewer-next" className="viewer-nav next" onClick={() => show(idx + 1)} aria-label={t.next}>
            <IcChevronRight size={32} />
          </button>
        )}
      </div>
      {m.text && <div className="viewer-caption">{m.text}</div>}
      <div className="viewer-count">
        {idx + 1} de {list.length}
      </div>
    </div>
  )
}
