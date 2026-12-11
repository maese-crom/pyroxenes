import { useState, type ReactNode } from 'react'
import { removeChat, updateChat, type ChatData } from '../core/chatStore'
import { l10n, num } from '../core/i18n'
import { formatSize } from '../core/kinds'
import { setPrefs, usePrefs, type Skin } from '../core/prefs'
import { back, chatPath, go } from '../core/router'
import { Avatar } from './Avatar'
import { Panel } from './Panel'
import { PhotoPicker } from './PhotoPicker'

const S = l10n({
  es: {
    title: 'Ajustes de la recreación',
    conversation: 'Conversación',
    whoAreYou: '¿Quién eres tú?',
    whoHint: 'Tus mensajes salen a la derecha, en verde.',
    contactName: 'Nombre del contacto',
    groupName: 'Nombre del grupo',
    status: 'Texto bajo el nombre',
    statusHint: 'Opcional. Por ejemplo: «en línea» o «últ. vez hoy a las 21:50».',
    nothing: '(nada)',
    contactPhoto: 'Foto del contacto',
    groupPhoto: 'Foto del grupo',
    yourPhoto: 'Tu foto',
    yourPhotoHint: 'Aparece en tus notas de voz.',
    wallpaper: 'Fondo de pantalla del chat',
    pickImage: 'Elegir imagen',
    look: 'Aspecto',
    mobileLike: 'En el móvil, parecerse a',
    layout: 'Diseño',
    layoutHint: 'En automático, en pantallas grandes se ve como WhatsApp Web.',
    auto: 'Automático',
    mobile: 'Móvil',
    theme: 'Tema',
    system: 'Sistema',
    light: 'Claro',
    dark: 'Oscuro',
    fontSize: 'Tamaño de la letra',
    small: 'Pequeño',
    medium: 'Mediano',
    large: 'Grande',
    language: 'Idioma',
    languageHint: 'De los menús y botones. Los mensajes se quedan como estaban.',
    data: 'Datos',
    stored: (msgs: number, files: number, size: string, source: string) =>
      `${num(msgs)} mensajes · ${num(files)} archivos · ${size} guardados en este dispositivo. Importado de «${source}».`,
    missing: (n: number) => ` ${num(n)} archivos no venían en el export.`,
    importOther: 'Importar otro chat',
    delete: 'Eliminar esta conversación',
    sure: 'Se borrará de este dispositivo. ¿Seguro?',
    yesDelete: 'Sí, eliminar',
    cancel: 'Cancelar',
  },
  en: {
    title: 'Recreation settings',
    conversation: 'Conversation',
    whoAreYou: 'Who are you?',
    whoHint: 'Your messages appear on the right, in green.',
    contactName: 'Contact name',
    groupName: 'Group name',
    status: 'Text under the name',
    statusHint: 'Optional. For example: “online” or “last seen today at 9:50 PM”.',
    nothing: '(none)',
    contactPhoto: 'Contact photo',
    groupPhoto: 'Group photo',
    yourPhoto: 'Your photo',
    yourPhotoHint: 'Shown on your voice messages.',
    wallpaper: 'Chat wallpaper',
    pickImage: 'Choose image',
    look: 'Appearance',
    mobileLike: 'On mobile, look like',
    layout: 'Layout',
    layoutHint: 'On automatic, large screens look like WhatsApp Web.',
    auto: 'Automatic',
    mobile: 'Mobile',
    theme: 'Theme',
    system: 'System',
    light: 'Light',
    dark: 'Dark',
    fontSize: 'Font size',
    small: 'Small',
    medium: 'Medium',
    large: 'Large',
    language: 'Language',
    languageHint: 'For menus and buttons. Messages stay as they were.',
    data: 'Data',
    stored: (msgs: number, files: number, size: string, source: string) =>
      `${num(msgs)} messages · ${num(files)} files · ${size} stored on this device. Imported from “${source}”.`,
    missing: (n: number) => ` ${num(n)} files weren't included in the export.`,
    importOther: 'Import another chat',
    delete: 'Delete this conversation',
    sure: 'It will be deleted from this device. Are you sure?',
    yesDelete: 'Yes, delete',
    cancel: 'Cancel',
  },
})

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
  const t = S()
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
    <Panel skin={skin} title={t.title} onClose={() => back(chatPath(chat.id))} className="settings">
      <section className="set-card">
        <h3>{t.conversation}</h3>
        <Field label={t.whoAreYou} hint={t.whoHint}>
          <div className="setup-people">
            {chat.participants.map((p) => (
              <button key={p} className={`person ${p === chat.me ? 'on' : ''}`} onClick={() => pickMe(p)}>
                <span className="radio" />
                {p}
              </button>
            ))}
          </div>
        </Field>
        <Field label={chat.isGroup ? t.groupName : t.contactName}>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => save({ contactName: name.trim() || chat.title })} />
        </Field>
        <Field label={t.status} hint={t.statusHint}>
          <input className="field" value={status} placeholder={t.nothing} onChange={(e) => setStatus(e.target.value)} onBlur={() => save({ status: status.trim() })} />
        </Field>
        <Field label={chat.isGroup ? t.groupPhoto : t.contactPhoto}>
          <div className="setup-photo">
            <Avatar blob={chat.avatar} size={56} group={chat.isGroup} />
            <PhotoPicker value={chat.avatar} onChange={(b) => save({ avatar: b })} />
          </div>
        </Field>
        <Field label={t.yourPhoto} hint={t.yourPhotoHint}>
          <div className="setup-photo">
            <Avatar blob={chat.myAvatar} size={56} />
            <PhotoPicker value={chat.myAvatar} onChange={(b) => save({ myAvatar: b })} />
          </div>
        </Field>
        <Field label={t.wallpaper}>
          {/* 2560 px cubre la pantalla de un móvil grande o de un PC sin que se vea borroso. */}
          <PhotoPicker value={chat.wallpaper} onChange={(b) => save({ wallpaper: b })} label={t.pickImage} maxSize={2560} quality={0.92} />
        </Field>
      </section>

      <section className="set-card">
        <h3>{t.look}</h3>
        <Field label={t.mobileLike}>
          <Choice
            value={prefs.mobileSkin}
            options={[
              ['android', 'Android'],
              ['ios', 'iPhone'],
            ]}
            onChange={(v) => setPrefs({ mobileSkin: v })}
          />
        </Field>
        <Field label={t.layout} hint={t.layoutHint}>
          <Choice
            value={prefs.layout}
            options={[
              ['auto', t.auto],
              ['web', 'WhatsApp Web'],
              ['mobile', t.mobile],
            ]}
            onChange={(v) => setPrefs({ layout: v })}
          />
        </Field>
        <Field label={t.theme}>
          <Choice
            value={prefs.theme}
            options={[
              ['system', t.system],
              ['light', t.light],
              ['dark', t.dark],
            ]}
            onChange={(v) => setPrefs({ theme: v })}
          />
        </Field>
        <Field label={t.fontSize}>
          <Choice
            value={prefs.fontSize}
            options={[
              ['small', t.small],
              ['medium', t.medium],
              ['large', t.large],
            ]}
            onChange={(v) => setPrefs({ fontSize: v })}
          />
        </Field>
        <Field label={t.language} hint={t.languageHint}>
          <Choice
            value={prefs.lang}
            options={[
              ['auto', t.auto],
              ['es', 'Español'],
              ['en', 'English'],
            ]}
            onChange={(v) => setPrefs({ lang: v })}
          />
        </Field>
      </section>

      <section className="set-card">
        <h3>{t.data}</h3>
        <p className="set-hint">
          {t.stored(chat.count, media.size, formatSize(totalSize), chat.sourceName)}
          {chat.missingMedia > 0 && t.missing(chat.missingMedia)}
        </p>
        <button className="btn-secondary" onClick={() => go('importar')}>
          {t.importOther}
        </button>{' '}
        {!confirmDelete ? (
          <button className="btn-danger" onClick={() => setConfirmDelete(true)}>
            {t.delete}
          </button>
        ) : (
          <span className="confirm">
            <span>{t.sure}</span>
            <button
              className="btn-danger"
              onClick={async () => {
                await removeChat(chat.id)
                go('', true)
              }}
            >
              {t.yesDelete}
            </button>
            <button className="btn-link" onClick={() => setConfirmDelete(false)}>
              {t.cancel}
            </button>
          </span>
        )}
      </section>
    </Panel>
  )
}
