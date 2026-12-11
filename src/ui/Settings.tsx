import { useState, type ReactNode } from 'react'
import { removeChat, updateChat, type ChatData } from '../core/chatStore'
import { formatSize } from '../core/kinds'
import { setPrefs, usePrefs, type Skin } from '../core/prefs'
import { back, chatPath, go } from '../core/router'
import { Avatar } from './Avatar'
import { Panel } from './Panel'
import { PhotoPicker } from './PhotoPicker'

function Choice<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, label]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="set-field">
      <div className="set-label">{label}</div>
      {hint && <div className="set-hint">{hint}</div>}
      {children}
    </div>
  )
}

export function Settings({ data, skin }: { data: ChatData; skin: Skin }) {
  const { chat, media } = data
  const prefs = usePrefs()
  const [name, setName] = useState(chat.contactName)
  const [status, setStatus] = useState(chat.status)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const save = (patch: Parameters<typeof updateChat>[1]) => void updateChat(chat.id, patch)
  const totalSize = [...media.values()].reduce((a, m) => a + m.size, 0)

  // Si el nombre del contacto era el del otro participante, lo cambiamos con él.
  const pickMe = (p: string) => {
    const oldOther = chat.participants.find((x) => x !== chat.me)
    const newOther = chat.participants.find((x) => x !== p)
    if (!chat.isGroup && newOther && chat.contactName === oldOther) {
      setName(newOther)
      save({ me: p, contactName: newOther })
    } else save({ me: p })
  }

  return (
    <Panel skin={skin} title="Ajustes de la recreación" onClose={() => back(chatPath(chat.id))} className="settings">
      <section className="set-card">
        <h3>Conversación</h3>
        <Field label="¿Quién eres tú?" hint="Tus mensajes salen a la derecha, en verde.">
          <div className="setup-people">
            {chat.participants.map((p) => (
              <button key={p} className={`person ${p === chat.me ? 'on' : ''}`} onClick={() => pickMe(p)}>
                <span className="radio" />
                {p}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Nombre del contacto">
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => save({ contactName: name.trim() || chat.title })} />
        </Field>
        <Field label="Texto bajo el nombre" hint="Opcional. Por ejemplo: «en línea» o «últ. vez hoy a las 21:50».">
          <input className="field" value={status} placeholder="(nada)" onChange={(e) => setStatus(e.target.value)} onBlur={() => save({ status: status.trim() })} />
        </Field>
        <Field label="Foto del contacto">
          <div className="setup-photo">
            <Avatar blob={chat.avatar} size={56} group={chat.isGroup} />
            <PhotoPicker value={chat.avatar} onChange={(b) => save({ avatar: b })} />
          </div>
        </Field>
        <Field label="Tu foto" hint="Aparece en tus notas de voz.">
          <div className="setup-photo">
            <Avatar blob={chat.myAvatar} size={56} />
            <PhotoPicker value={chat.myAvatar} onChange={(b) => save({ myAvatar: b })} />
          </div>
        </Field>
        <Field label="Fondo de pantalla del chat">
          {/* 2560 px cubre la pantalla de un móvil grande o de un PC sin que se vea borroso. */}
          <PhotoPicker value={chat.wallpaper} onChange={(b) => save({ wallpaper: b })} label="Elegir imagen" maxSize={2560} quality={0.92} />
        </Field>
      </section>

      <section className="set-card">
        <h3>Aspecto</h3>
        <Field label="En el móvil, parecerse a">
          <Choice
            value={prefs.mobileSkin}
            options={[
              ['android', 'Android'],
              ['ios', 'iPhone'],
            ]}
            onChange={(v) => setPrefs({ mobileSkin: v })}
          />
        </Field>
        <Field label="Diseño" hint="En automático, en pantallas grandes se ve como WhatsApp Web.">
          <Choice
            value={prefs.layout}
            options={[
              ['auto', 'Automático'],
              ['web', 'WhatsApp Web'],
              ['mobile', 'Móvil'],
            ]}
            onChange={(v) => setPrefs({ layout: v })}
          />
        </Field>
        <Field label="Tema">
          <Choice
            value={prefs.theme}
            options={[
              ['system', 'Sistema'],
              ['light', 'Claro'],
              ['dark', 'Oscuro'],
            ]}
            onChange={(v) => setPrefs({ theme: v })}
          />
        </Field>
        <Field label="Tamaño de la letra">
          <Choice
            value={prefs.fontSize}
            options={[
              ['small', 'Pequeño'],
              ['medium', 'Mediano'],
              ['large', 'Grande'],
            ]}
            onChange={(v) => setPrefs({ fontSize: v })}
          />
        </Field>
      </section>

      <section className="set-card">
        <h3>Datos</h3>
        <p className="set-hint">
          {chat.count.toLocaleString('es-ES')} mensajes · {media.size.toLocaleString('es-ES')} archivos · {formatSize(totalSize)} guardados en este
          dispositivo. Importado de «{chat.sourceName}».
          {chat.missingMedia > 0 && ` ${chat.missingMedia.toLocaleString('es-ES')} archivos no venían en el export.`}
        </p>
        <button className="btn-secondary" onClick={() => go('importar')}>
          Importar otro chat
        </button>{' '}
        {!confirmDelete ? (
          <button className="btn-danger" onClick={() => setConfirmDelete(true)}>
            Eliminar esta conversación
          </button>
        ) : (
          <span className="confirm">
            <span>Se borrará de este dispositivo. ¿Seguro?</span>
            <button
              className="btn-danger"
              onClick={async () => {
                await removeChat(chat.id)
                go('', true)
              }}
            >
              Sí, eliminar
            </button>
            <button className="btn-link" onClick={() => setConfirmDelete(false)}>
              Cancelar
            </button>
          </span>
        )}
      </section>
    </Panel>
  )
}
