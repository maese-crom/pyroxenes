import { useState } from 'react'
import { updateChat, type ChatData } from '../core/chatStore'
import { longDate } from '../core/dates'
import { l10n, num } from '../core/i18n'
import { chatPath, go } from '../core/router'
import { Avatar } from './Avatar'
import { PhotoPicker } from './PhotoPicker'

const S = l10n({
  es: {
    loaded: 'Conversación cargada',
    summary: (n: number, from: string, to: string) => `${num(n)} mensajes, del ${from} al ${to}.`,
    missing: (n: number) => ` ${num(n)} archivos no venían en el export y se mostrarán como «no disponible».`,
    whoAreYou: '¿Quién eres tú en esta conversación?',
    whoHint: 'Tus mensajes aparecerán a la derecha, en verde, como en tu WhatsApp.',
    contactName: '¿Cómo se llama el contacto?',
    contactHint: 'El nombre que aparece arriba del chat, tal y como lo tenías guardado.',
    contactPhoto: 'Foto del contacto',
    groupPhoto: 'Foto del grupo',
    open: 'Abrir conversación',
  },
  en: {
    loaded: 'Conversation loaded',
    summary: (n: number, from: string, to: string) => `${num(n)} messages, from ${from} to ${to}.`,
    missing: (n: number) => ` ${num(n)} files weren't included in the export and will show as “unavailable”.`,
    whoAreYou: 'Who are you in this conversation?',
    whoHint: 'Your messages will appear on the right, in green, like in your WhatsApp.',
    contactName: "What's the contact's name?",
    contactHint: 'The name shown at the top of the chat, the way you had it saved.',
    contactPhoto: 'Contact photo',
    groupPhoto: 'Group photo',
    open: 'Open conversation',
  },
})

/** Tras importar: quién soy, cómo se llama el contacto y su foto. */
export function SetupScreen({ data }: { data: ChatData }) {
  const { chat } = data
  const t = S()
  // En un grupo no se marca a nadie si no sabemos quién exportó: mejor que elija.
  const [me, setMe] = useState(chat.me ?? (chat.isGroup ? null : (chat.participants[0] ?? null)))
  const others = chat.participants.filter((p) => p !== me)
  const [name, setName] = useState(chat.contactName)
  const [nameTouched, setNameTouched] = useState(false)
  const [avatar, setAvatar] = useState<Blob | undefined>(chat.avatar)

  const pickMe = (p: string) => {
    setMe(p)
    if (!nameTouched && !chat.isGroup) setName(chat.participants.find((x) => x !== p) ?? name)
  }

  const finish = async () => {
    await updateChat(chat.id, { me, contactName: name.trim() || others[0] || chat.title, avatar, setupDone: true })
    go(chatPath(chat.id), true)
  }

  return (
    <div className="setup">
      <div className="setup-card">
        <h1>{t.loaded}</h1>
        <p className="setup-summary">
          {t.summary(chat.count, longDate(chat.firstTs), longDate(chat.lastTs))}
          {chat.missingMedia > 0 && t.missing(chat.missingMedia)}
        </p>

        <h2>{t.whoAreYou}</h2>
        <p className="setup-hint">{t.whoHint}</p>
        <div className="setup-people">
          {chat.participants.map((p) => (
            <button key={p} className={`person ${p === me ? 'on' : ''}`} onClick={() => pickMe(p)}>
              <span className="radio" />
              {p}
            </button>
          ))}
        </div>

        {!chat.isGroup && (
          <>
            <h2>{t.contactName}</h2>
            <p className="setup-hint">{t.contactHint}</p>
            <input
              className="field"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setNameTouched(true)
              }}
            />
          </>
        )}

        <h2>{chat.isGroup ? t.groupPhoto : t.contactPhoto}</h2>
        <div className="setup-photo">
          <Avatar blob={avatar} size={72} group={chat.isGroup} />
          <PhotoPicker value={avatar} onChange={setAvatar} />
        </div>

        <button className="btn-primary wide" onClick={() => void finish()} disabled={!me}>
          {t.open}
        </button>
      </div>
    </div>
  )
}
