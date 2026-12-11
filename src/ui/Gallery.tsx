import { useMemo } from 'react'
import { toggle, usePlayer } from '../core/audio'
import { emitChatAction } from '../core/chatEvents'
import type { ChatData } from '../core/chatStore'
import { durationLabel, fullDateTime, monthLabel } from '../core/dates'
import { mediaKey } from '../core/db'
import { l10n } from '../core/i18n'
import { formatSize } from '../core/kinds'
import { useMediaUrl } from '../core/mediaStore'
import type { Skin } from '../core/prefs'
import { back, chatPath, go } from '../core/router'
import type { Msg } from '../core/types'
import { DocIcon } from './Bubbles'
import { IcLink, IcPause, IcPlay, IcVideo } from './icons'
import { Panel } from './Panel'

const S = l10n({
  es: {
    tabs: { multimedia: 'Multimedia', audios: 'Audios', docs: 'Docs', enlaces: 'Enlaces' },
    you: 'Tú',
    noMedia: 'No hay fotos ni vídeos.',
    pause: 'Pausar',
    play: 'Reproducir',
    viewInChat: 'Ver en el chat',
    noAudio: 'No hay audios.',
    noDocs: 'No hay documentos.',
    noLinks: 'No hay enlaces.',
  },
  en: {
    tabs: { multimedia: 'Media', audios: 'Audio', docs: 'Docs', enlaces: 'Links' },
    you: 'You',
    noMedia: 'No photos or videos.',
    pause: 'Pause',
    play: 'Play',
    viewInChat: 'Show in chat',
    noAudio: 'No audio.',
    noDocs: 'No documents.',
    noLinks: 'No links.',
  },
})

/** Pestañas (el id va en la URL: no se traduce). */
const TABS = ['multimedia', 'audios', 'docs', 'enlaces'] as const

const URL_RE = /(?:https?:\/\/|www\.)[^\s<]*[^\s<.,:;"')\]!?]/gi

function groupByMonth(list: Msg[]): [string, Msg[]][] {
  const groups = new Map<string, Msg[]>()
  for (const m of [...list].reverse()) {
    const label = monthLabel(m.ts)
    if (!groups.has(label)) groups.set(label, [])
    groups.get(label)!.push(m)
  }
  return [...groups]
}

function GridCell({ chatId, m }: { chatId: string; m: Msg }) {
  const thumb = useMediaUrl(chatId, m.kind === 'image' ? m.file : undefined, 'thumb')
  const poster = useMediaUrl(chatId, m.kind !== 'image' ? m.file : undefined, 'poster')
  const src = thumb ?? poster
  return (
    <button className="grid-cell" onClick={() => go(chatPath(chatId, `ver/${m.id}`))}>
      {src ? <img src={src} alt="" loading="lazy" decoding="async" /> : <span className="media-ph" />}
      {m.kind !== 'image' && (
        <span className="grid-badge">
          <IcVideo size={14} />
        </span>
      )}
    </button>
  )
}

export function Gallery({ data, skin, tab }: { data: ChatData; skin: Skin; tab: string }) {
  const { chat, messages, media } = data
  const p = usePlayer()
  const lists = useMemo(() => {
    const visual: Msg[] = []
    const audios: Msg[] = []
    const docs: Msg[] = []
    const links: { m: Msg; url: string }[] = []
    for (const m of messages) {
      if (!m.file && m.kind !== 'text') continue
      if ((m.kind === 'image' || m.kind === 'video' || m.kind === 'gif') && m.file) visual.push(m)
      else if (m.kind === 'voice' || m.kind === 'audio') audios.push(m)
      else if (m.kind === 'document') docs.push(m)
      else if (m.kind === 'text' && m.text) for (const u of m.text.match(URL_RE) ?? []) links.push({ m, url: u })
    }
    return { visual, audios, docs, links }
  }, [messages])

  const goToMsg = (id: number) => {
    back(chatPath(chat.id))
    setTimeout(() => emitChatAction(chat.id, { type: 'jump', msgId: id }), 80)
  }
  const t = S()
  const who = (m: Msg) => (m.author === chat.me ? t.you : (m.author ?? ''))

  return (
    <Panel skin={skin} title={chat.contactName || chat.title} onClose={() => back(chatPath(chat.id))} className="gallery">
      <nav className="tabs">
        {TABS.map((id) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => go(chatPath(chat.id, `media/${id}`), true)}>
            {t.tabs[id]}
          </button>
        ))}
      </nav>

      {tab === 'multimedia' &&
        (lists.visual.length ? (
          groupByMonth(lists.visual).map(([month, ms]) => (
            <section key={month}>
              <h3 className="month">{month}</h3>
              <div className="grid">
                {ms.map((m) => (
                  <GridCell key={m.id} chatId={chat.id} m={m} />
                ))}
              </div>
            </section>
          ))
        ) : (
          <p className="empty">{t.noMedia}</p>
        ))}

      {tab === 'audios' &&
        (lists.audios.length ? (
          <ul className="g-list">
            {[...lists.audios].reverse().map((m) => {
              const playing = p.key === mediaKey(chat.id, m.file!) && p.playing
              return (
                <li key={m.id} className="g-item">
                  <button className="g-play" onClick={() => toggle(chat.id, m.file!)} aria-label={playing ? t.pause : t.play}>
                    {playing ? <IcPause /> : <IcPlay />}
                  </button>
                  <span className="g-main">
                    <span className="g-title">
                      {who(m)} · {durationLabel(media.get(m.file!)?.duration)}
                    </span>
                    <span className="g-sub">{fullDateTime(m.ts)}</span>
                  </span>
                  <button className="btn-link" onClick={() => goToMsg(m.id)}>
                    {t.viewInChat}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="empty">{t.noAudio}</p>
        ))}

      {tab === 'docs' &&
        (lists.docs.length ? (
          <ul className="g-list">
            {[...lists.docs].reverse().map((m) => {
              const info = media.get(m.file!)
              return (
                <li key={m.id} className="g-item">
                  <DocIcon ext={info?.ext ?? ''} />
                  <span className="g-main">
                    <span className="g-title">{m.title ?? m.file}</span>
                    <span className="g-sub">
                      {info ? `${formatSize(info.size)} · ` : ''}
                      {fullDateTime(m.ts)}
                    </span>
                  </span>
                  <button className="btn-link" onClick={() => goToMsg(m.id)}>
                    {t.viewInChat}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="empty">{t.noDocs}</p>
        ))}

      {tab === 'enlaces' &&
        (lists.links.length ? (
          <ul className="g-list">
            {[...lists.links].reverse().map(({ m, url }, i) => (
              <li key={`${m.id}-${i}`} className="g-item">
                <span className="g-link-ic">
                  <IcLink />
                </span>
                <a className="g-main" href={/^https?:/i.test(url) ? url : `https://${url}`} target="_blank" rel="noopener noreferrer">
                  <span className="g-title link">{url}</span>
                  <span className="g-sub">{fullDateTime(m.ts)}</span>
                </a>
                <button className="btn-link" onClick={() => goToMsg(m.id)}>
                  {t.viewInChat}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">{t.noLinks}</p>
        ))}
    </Panel>
  )
}
