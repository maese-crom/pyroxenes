import { useMemo } from 'react'
import { emitChatAction } from '../core/chatEvents'
import type { ChatData } from '../core/chatStore'
import { longDate } from '../core/dates'
import { l10n, num } from '../core/i18n'
import type { Skin } from '../core/prefs'
import { back, chatPath, go } from '../core/router'
import type { Msg } from '../core/types'
import { useMediaUrl } from '../core/mediaStore'
import { Avatar } from './Avatar'
import { IcCall, IcChevronRight, IcSearch, IcSettings, IcVideo } from './icons'
import { Panel } from './Panel'

const S = l10n({
  es: {
    contactInfo: 'Info. del contacto',
    group: (n: number) => `Grupo · ${n} participantes`,
    call: 'Llamar',
    video: 'Vídeo',
    search: 'Buscar',
    filesWeb: 'Archivos, enlaces y documentos',
    filesMobile: 'Multimedia, enlaces y docs',
    voiceNotes: 'Notas de voz',
    messages: 'Mensajes',
    since: 'Desde',
    until: 'Hasta',
    settings: 'Ajustes de la recreación',
  },
  en: {
    contactInfo: 'Contact info',
    group: (n: number) => `Group · ${n} members`,
    call: 'Audio',
    video: 'Video',
    search: 'Search',
    filesWeb: 'Media, links and docs',
    filesMobile: 'Media, links, and docs',
    voiceNotes: 'Voice messages',
    messages: 'Messages',
    since: 'From',
    until: 'To',
    settings: 'Recreation settings',
  },
})

const isVisual = (m: Msg) => (m.kind === 'image' || m.kind === 'video' || m.kind === 'gif') && !!m.file

function Thumb({ chatId, m }: { chatId: string; m: Msg }) {
  const url = useMediaUrl(chatId, m.kind === 'image' ? m.file : undefined, 'thumb')
  const poster = useMediaUrl(chatId, m.kind !== 'image' ? m.file : undefined, 'poster')
  const src = url ?? poster
  return (
    <button className="info-thumb" onClick={() => go(chatPath(chatId, `ver/${m.id}`))}>
      {src ? <img src={src} alt="" loading="lazy" /> : <span className="media-ph" />}
    </button>
  )
}

export function ContactInfo({ data, skin }: { data: ChatData; skin: Skin }) {
  const { chat, messages } = data
  const stats = useMemo(() => {
    const s = { visual: [] as Msg[], voice: 0, docs: 0, links: 0, texts: 0 }
    for (const m of messages) {
      if (isVisual(m)) s.visual.push(m)
      else if (m.kind === 'voice') s.voice++
      else if (m.kind === 'document') s.docs++
      if (m.kind === 'text') {
        s.texts++
        if (m.text && /https?:\/\//.test(m.text)) s.links++
      }
    }
    return s
  }, [messages])
  const name = chat.contactName || chat.title
  const close = () => back(chatPath(chat.id))
  const mediaCount = stats.visual.length + stats.docs + stats.links
  const t = S()

  return (
    <Panel skin={skin} title={skin === 'web' ? t.contactInfo : ''} onClose={close} className="info">
      <div className="info-hero">
        <Avatar blob={chat.avatar} size={skin === 'web' ? 200 : 120} group={chat.isGroup} />
        <h2 className="info-name">{name}</h2>
        <p className="info-sub">{chat.isGroup ? t.group(chat.participants.length) : chat.status || ' '}</p>
        {skin !== 'web' && (
          <div className="info-actions">
            <span className="info-action" aria-hidden="true">
              <IcCall size={22} />
              <span>{t.call}</span>
            </span>
            <span className="info-action" aria-hidden="true">
              <IcVideo size={22} />
              <span>{t.video}</span>
            </span>
            <button
              className="info-action"
              onClick={() => {
                close()
                setTimeout(() => emitChatAction(chat.id, { type: 'search' }), 50)
              }}
            >
              <IcSearch size={22} />
              <span>{t.search}</span>
            </button>
          </div>
        )}
      </div>

      <section className="info-card">
        <button className="info-row" onClick={() => go(chatPath(chat.id, 'media/multimedia'))}>
          <span className="info-row-title">{skin === 'web' ? t.filesWeb : t.filesMobile}</span>
          <span className="info-row-count">
            {num(mediaCount)} <IcChevronRight size={20} />
          </span>
        </button>
        {stats.visual.length > 0 && (
          <div className="info-thumbs">
            {stats.visual
              .slice(-6)
              .reverse()
              .map((m) => (
                <Thumb key={m.id} chatId={chat.id} m={m} />
              ))}
          </div>
        )}
        <button className="info-row" onClick={() => go(chatPath(chat.id, 'media/audios'))}>
          <span className="info-row-title">{t.voiceNotes}</span>
          <span className="info-row-count">
            {num(stats.voice)} <IcChevronRight size={20} />
          </span>
        </button>
      </section>

      <section className="info-card">
        <div className="info-row static">
          <span className="info-row-title">{t.messages}</span>
          <span className="info-row-count">{num(chat.count)}</span>
        </div>
        <div className="info-row static">
          <span className="info-row-title">{t.since}</span>
          <span className="info-row-count">{longDate(chat.firstTs)}</span>
        </div>
        <div className="info-row static">
          <span className="info-row-title">{t.until}</span>
          <span className="info-row-count">{longDate(chat.lastTs)}</span>
        </div>
      </section>

      <section className="info-card">
        <button className="info-row" onClick={() => go(chatPath(chat.id, 'ajustes'))}>
          <span className="info-row-title with-ic">
            <IcSettings size={20} /> {t.settings}
          </span>
          <IcChevronRight size={20} />
        </button>
      </section>
    </Panel>
  )
}
