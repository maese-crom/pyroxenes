import { useState, type ReactNode } from 'react'
import { isNoAnswer } from '../core/calls'
import { useChats } from '../core/chatStore'
import { durationLabel, listTimeLabel } from '../core/dates'
import { l10n } from '../core/i18n'
import type { Skin } from '../core/prefs'
import { chatPath, go } from '../core/router'
import type { ChatMeta } from '../core/types'
import { normalize } from '../core/textUtils'
import { Avatar } from './Avatar'
import {
  IcBlock,
  IcCall,
  IcCamera,
  IcDoc,
  IcMic,
  IcMissedCall,
  IcMissedVideo,
  IcMore,
  IcNewChat,
  IcPhoto,
  IcPlus,
  IcSearch,
  IcVideo,
  Ticks,
} from './icons'
import { Menu } from './Menu'

const S = l10n({
  es: {
    photo: 'Foto',
    video: 'Vídeo',
    document: 'Documento',
    deletedMine: 'Eliminaste este mensaje.',
    deletedTheirs: 'Se eliminó este mensaje.',
    media: 'Multimedia',
    videoCall: 'Videollamada',
    voiceCall: 'Llamada de voz',
    missedVideo: 'Videollamada perdida',
    missedVoice: 'Llamada de voz perdida',
    importChat: 'Importar chat',
    menu: 'Menú',
    importOther: 'Importar otro chat',
    settings: 'Ajustes de la recreación',
    searchWeb: 'Buscar un chat o iniciar uno nuevo',
    search: 'Buscar',
    all: 'Todos',
    unread: 'No leídos',
    favorites: 'Favoritos',
    groups: 'Grupos',
  },
  en: {
    photo: 'Photo',
    video: 'Video',
    document: 'Document',
    deletedMine: 'You deleted this message',
    deletedTheirs: 'This message was deleted',
    media: 'Media',
    videoCall: 'Video call',
    voiceCall: 'Voice call',
    missedVideo: 'Missed video call',
    missedVoice: 'Missed voice call',
    importChat: 'Import chat',
    menu: 'Menu',
    importOther: 'Import another chat',
    settings: 'Recreation settings',
    searchWeb: 'Search or start a new chat',
    search: 'Search',
    all: 'All',
    unread: 'Unread',
    favorites: 'Favorites',
    groups: 'Groups',
  },
})

function preview(chat: ChatMeta): ReactNode {
  const l = chat.last
  if (!l) return ''
  const t = S()
  const mine = l.author != null && l.author === chat.me
  const who = chat.isGroup && l.author && !mine ? `${l.author}: ` : ''
  const ticks = mine ? <Ticks className="ticks" /> : null
  const icon = (ic: ReactNode, text: string) => (
    <>
      {ticks}
      {who}
      <span className="pv-ic">{ic}</span>
      {text}
    </>
  )
  switch (l.kind) {
    case 'voice':
      return icon(<IcMic size={16} />, durationLabel(l.duration))
    case 'image':
      return icon(<IcPhoto size={16} />, l.text || t.photo)
    case 'video':
    case 'gif':
      return icon(<IcPhoto size={16} />, l.text || (l.kind === 'gif' ? 'GIF' : t.video))
    case 'sticker':
      return icon(<IcPhoto size={16} />, 'Sticker')
    case 'document':
      return icon(<IcDoc size={16} />, l.title ?? t.document)
    case 'deleted':
      return icon(<IcBlock size={16} />, mine ? t.deletedMine : t.deletedTheirs)
    case 'omitted':
      return icon(<IcPhoto size={16} />, l.text || t.media)
    case 'call':
    case 'missedCall': {
      const missed = !mine && (l.kind === 'missedCall' || isNoAnswer(l.text))
      const ic = missed ? (l.video ? <IcMissedVideo size={16} /> : <IcMissedCall size={16} />) : l.video ? <IcVideo size={16} /> : <IcCall size={16} />
      return icon(<span className={missed ? 'pv-missed' : undefined}>{ic}</span>, missed ? (l.video ? t.missedVideo : t.missedVoice) : l.video ? t.videoCall : t.voiceCall)
    }
    default:
      return (
        <>
          {ticks}
          {who}
          {l.text ?? ''}
        </>
      )
  }
}

export function ChatList({ skin, activeId }: { skin: Skin; activeId?: string | null }) {
  const t = S()
  const chats = useChats()
  const [q, setQ] = useState('')
  const [menu, setMenu] = useState(false)
  const shown = (chats ?? []).filter((c) => !q || normalize(c.contactName || c.title).includes(normalize(q)))
  const open = (c: ChatMeta) => go(chatPath(c.id, c.setupDone ? '' : 'configurar'))

  return (
    <section className="chat-list">
      <header className="list-head">
        <h1>Chats</h1>
        <div className="head-actions">
          {skin === 'web' ? (
            <button className="ic" onClick={() => go('importar')} aria-label={t.importChat} title={t.importChat}>
              <IcNewChat />
            </button>
          ) : (
            <span className="ic" aria-hidden="true">
              <IcCamera />
            </span>
          )}
          <button className="ic" onClick={() => setMenu(true)} aria-label={t.menu}>
            <IcMore />
          </button>
        </div>
        {menu && (
          <Menu
            items={[
              { label: t.importOther, onClick: () => go('importar') },
              ...(activeId ? [{ label: t.settings, onClick: () => go(chatPath(activeId, 'ajustes')) }] : []),
            ]}
            onClose={() => setMenu(false)}
          />
        )}
      </header>
      <div className="list-search">
        <span className="ic">
          <IcSearch size={20} />
        </span>
        <input placeholder={skin === 'web' ? t.searchWeb : t.search} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="list-chips" aria-hidden="true">
        <span className="lchip on">{t.all}</span>
        <span className="lchip">{t.unread}</span>
        <span className="lchip">{t.favorites}</span>
        <span className="lchip">{t.groups}</span>
      </div>
      <ul className="list-rows">
        {shown.map((c) => (
          <li key={c.id}>
            <button className={`list-row ${c.id === activeId ? 'active' : ''}`} onClick={() => open(c)}>
              <Avatar blob={c.avatar} size={skin === 'web' ? 49 : 52} group={c.isGroup} />
              <span className="lr-main">
                <span className="lr-top">
                  <span className="lr-name">{c.contactName || c.title}</span>
                  <span className="lr-time">{listTimeLabel(c.lastTs, skin)}</span>
                </span>
                <span className="lr-preview">{preview(c)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {skin !== 'web' && (
        <button className="fab" onClick={() => go('importar')} aria-label={t.importChat}>
          <IcPlus />
        </button>
      )}
    </section>
  )
}
