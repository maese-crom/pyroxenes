import { useState, type ReactNode } from 'react'
import { isNoAnswer } from '../core/calls'
import { useChats } from '../core/chatStore'
import { durationLabel, listTimeLabel } from '../core/dates'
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

function preview(chat: ChatMeta): ReactNode {
  const l = chat.last
  if (!l) return ''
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
      return icon(<IcPhoto size={16} />, l.text || 'Foto')
    case 'video':
    case 'gif':
      return icon(<IcPhoto size={16} />, l.text || (l.kind === 'gif' ? 'GIF' : 'Vídeo'))
    case 'sticker':
      return icon(<IcPhoto size={16} />, 'Sticker')
    case 'document':
      return icon(<IcDoc size={16} />, l.title ?? 'Documento')
    case 'deleted':
      return icon(<IcBlock size={16} />, mine ? 'Eliminaste este mensaje.' : 'Se eliminó este mensaje.')
    case 'omitted':
      return icon(<IcPhoto size={16} />, l.text || 'Multimedia')
    case 'call':
    case 'missedCall': {
      const name = l.video ? 'Videollamada' : 'Llamada de voz'
      const missed = !mine && (l.kind === 'missedCall' || isNoAnswer(l.text))
      const ic = missed ? (l.video ? <IcMissedVideo size={16} /> : <IcMissedCall size={16} />) : l.video ? <IcVideo size={16} /> : <IcCall size={16} />
      return icon(<span className={missed ? 'pv-missed' : undefined}>{ic}</span>, missed ? `${name} perdida` : name)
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
            <button className="ic" onClick={() => go('importar')} aria-label="Importar chat" title="Importar chat">
              <IcNewChat />
            </button>
          ) : (
            <span className="ic" aria-hidden="true">
              <IcCamera />
            </span>
          )}
          <button className="ic" onClick={() => setMenu(true)} aria-label="Menú">
            <IcMore />
          </button>
        </div>
        {menu && (
          <Menu
            items={[
              { label: 'Importar otro chat', onClick: () => go('importar') },
              ...(activeId ? [{ label: 'Ajustes de la recreación', onClick: () => go(chatPath(activeId, 'ajustes')) }] : []),
            ]}
            onClose={() => setMenu(false)}
          />
        )}
      </header>
      <div className="list-search">
        <span className="ic">
          <IcSearch size={20} />
        </span>
        <input placeholder={skin === 'web' ? 'Buscar un chat o iniciar uno nuevo' : 'Buscar'} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="list-chips" aria-hidden="true">
        <span className="lchip on">Todos</span>
        <span className="lchip">No leídos</span>
        <span className="lchip">Favoritos</span>
        <span className="lchip">Grupos</span>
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
        <button className="fab" onClick={() => go('importar')} aria-label="Importar chat">
          <IcPlus />
        </button>
      )}
    </section>
  )
}
