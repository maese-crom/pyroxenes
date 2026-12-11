import { useState } from 'react'
import { updateChat, type ChatData } from '../core/chatStore'
import { longDate } from '../core/dates'
import { chatPath, go } from '../core/router'
import { Avatar } from './Avatar'
import { PhotoPicker } from './PhotoPicker'

/** Tras importar: quién soy, cómo se llama el contacto y su foto. */
export function SetupScreen({ data }: { data: ChatData }) {
  const { chat } = data
  const [me, setMe] = useState(chat.me ?? chat.participants[0] ?? null)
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
        <h1>Conversación cargada</h1>
        <p className="setup-summary">
          {chat.count.toLocaleString('es-ES')} mensajes, del {longDate(chat.firstTs)} al {longDate(chat.lastTs)}.
          {chat.missingMedia > 0 && (
            <>
              {' '}
              {chat.missingMedia.toLocaleString('es-ES')} archivos no venían en el export y se mostrarán como «no disponible».
            </>
          )}
        </p>

        <h2>¿Quién eres tú en esta conversación?</h2>
        <p className="setup-hint">Tus mensajes aparecerán a la derecha, en verde, como en tu WhatsApp.</p>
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
            <h2>¿Cómo se llama el contacto?</h2>
            <p className="setup-hint">El nombre que aparece arriba del chat, tal y como lo tenías guardado.</p>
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

        <h2>Foto del contacto</h2>
        <div className="setup-photo">
          <Avatar blob={avatar} size={72} group={chat.isGroup} />
          <PhotoPicker value={avatar} onChange={setAvatar} />
        </div>

        <button className="btn-primary wide" onClick={() => void finish()} disabled={!me}>
          Abrir conversación
        </button>
      </div>
    </div>
  )
}
