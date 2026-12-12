import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { refreshChats, updateChat, useChats } from '../core/chatStore'
import {
  DRIVE_KEY,
  directLink,
  downloadFromDrive,
  parseDriveLink,
  refFromQuery,
  type DriveProgress,
  type DriveRef,
} from '../core/drive'
import { demoSource, fetchDemo } from '../core/demo'
import { l10n, useLang } from '../core/i18n'
import { importExport, type ImportProgress } from '../core/importer'
import { formatSize } from '../core/kinds'
import { setPrefs } from '../core/prefs'
import { back, chatPath, go, useRoute } from '../core/router'
import type { ChatMeta } from '../core/types'
import { IcBack, IcDownload, IcLink } from './icons'

const S = l10n({
  es: {
    phase: {
      abriendo: 'Abriendo el archivo…',
      leyendo: 'Leyendo la conversación…',
      multimedia: 'Guardando fotos, audios y documentos…',
      guardando: 'Terminando…',
    } as Record<ImportProgress['phase'], string>,
    notZip: 'Elige el archivo .zip que genera WhatsApp al exportar el chat.',
    notDrive: 'Ese enlace no parece de Google Drive. Cópialo desde Drive con «Compartir» › «Copiar enlace».',
    noDevExport: 'No hay export de prueba (define DEV_EXPORT al arrancar).',
    back: 'Atrás',
    downloading: 'Descargando de Google Drive…',
    of: (a: string, b: string) => `${a} de ${b}`,
    cancel: 'Cancelar',
    files: (done: number, total: number) => `${done} de ${total} archivos`,
    local: 'Todo se procesa en este dispositivo. Nada se sube a internet.',
    title: 'Recupera una conversación',
    linkedLead:
      'Este enlace trae una conversación de WhatsApp guardada en Google Drive. Toca el botón para descargarla y verla aquí, con sus fotos y audios.',
    loadChat: 'Cargar conversación',
    once: 'Se descarga una sola vez y queda guardada en este dispositivo. Mejor con wifi.',
    pickInstead: 'Elegir un archivo .zip en su lugar',
    lead: (zip: ReactNode, exp: ReactNode) => (
      <>
        Carga el archivo {zip} que genera WhatsApp con la opción {exp} y la conversación se verá aquí igual que en WhatsApp,
        con sus fotos y audios.
      </>
    ),
    exportChat: 'Exportar chat',
    pickZip: 'Elegir archivo .zip',
    drop: 'o arrástralo a esta ventana',
    pasteDrive: 'o pega el enlace de Google Drive',
    load: 'Cargar',
    driveHint:
      'Compártelo como «Cualquier persona con el enlace». Cuando termine de cargar puedes dejar de compartirlo: la copia queda en este dispositivo.',
    directLabel: 'Enlace directo para enviárselo a otra persona:',
    copied: 'Copiado',
    copy: 'Copiar',
    howto: '¿Cómo se exporta un chat?',
    openChat: 'Abre el chat en WhatsApp.',
    android: (b: (t: string) => ReactNode) => [
      <>
        Toca {b('⋮')} › {b('Más')} › {b('Exportar chat')}.
      </>,
      <>Elige {b('Incluir archivos')}.</>,
      <>Guarda el .zip (en Drive, por correo, etc.).</>,
    ],
    ios: (b: (t: string) => ReactNode) => [
      <>Toca el nombre del contacto arriba.</>,
      <>
        Baja hasta {b('Exportar chat')} › {b('Adjuntar archivos')}.
      </>,
      <>Guárdalo en Archivos.</>,
    ],
    devExport: 'Cargar export de prueba (desarrollo)',
    otherLang: 'English',
  },
  en: {
    phase: {
      abriendo: 'Opening the file…',
      leyendo: 'Reading the chat…',
      multimedia: 'Saving photos, audio and documents…',
      guardando: 'Finishing…',
    },
    notZip: 'Choose the .zip file WhatsApp creates when you export the chat.',
    notDrive: "That doesn't look like a Google Drive link. Copy it from Drive with “Share” › “Copy link”.",
    noDevExport: 'No test export (set DEV_EXPORT when starting).',
    back: 'Back',
    downloading: 'Downloading from Google Drive…',
    of: (a: string, b: string) => `${a} of ${b}`,
    cancel: 'Cancel',
    files: (done: number, total: number) => `${done} of ${total} files`,
    local: 'Everything is processed on this device. Nothing is uploaded.',
    title: 'Bring back a conversation',
    linkedLead:
      'This link brings a WhatsApp conversation saved in Google Drive. Tap the button to download it and see it here, with its photos and voice messages.',
    loadChat: 'Load conversation',
    once: "It's downloaded only once and stays saved on this device. Wi-Fi recommended.",
    pickInstead: 'Choose a .zip file instead',
    lead: (zip: ReactNode, exp: ReactNode) => (
      <>
        Load the {zip} file WhatsApp creates with the {exp} option and the conversation will look here just like in
        WhatsApp, with its photos and voice messages.
      </>
    ),
    exportChat: 'Export chat',
    pickZip: 'Choose .zip file',
    drop: 'or drag it into this window',
    pasteDrive: 'or paste the Google Drive link',
    load: 'Load',
    driveHint:
      'Share it as “Anyone with the link”. Once it has loaded you can stop sharing it: the copy stays on this device.',
    directLabel: 'Direct link to send to someone else:',
    copied: 'Copied',
    copy: 'Copy',
    howto: 'How do I export a chat?',
    openChat: 'Open the chat in WhatsApp.',
    android: (b: (t: string) => ReactNode) => [
      <>
        Tap {b('⋮')} › {b('More')} › {b('Export chat')}.
      </>,
      <>Choose {b('Include media')}.</>,
      <>Save the .zip (to Drive, by email, etc.).</>,
    ],
    ios: (b: (t: string) => ReactNode) => [
      <>Tap the contact's name at the top.</>,
      <>
        Scroll down to {b('Export chat')} › {b('Attach media')}.
      </>,
      <>Save it to Files.</>,
    ],
    devExport: 'Load test export (development)',
    otherLang: 'Español',
  },
})

const bold = (t: string) => <b>{t}</b>

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function ImportScreen() {
  const t = S()
  const lang = useLang()
  const chats = useChats()
  const route = useRoute()
  const input = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const [progress, setProgress] = useState<ImportProgress | null>(null)
  const [dl, setDl] = useState<DriveProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [drag, setDrag] = useState(false)
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)

  // Enlace directo (#/importar?drive=…), sólo si esta web tiene clave de Drive.
  const linked = DRIVE_KEY && route.view === 'import' ? refFromQuery(route.arg) : null
  const already = linked ? chats?.find((c) => c.driveId === linked.id) : undefined

  // Si esa conversación ya está cargada, abrirla en vez de descargarla otra vez.
  useEffect(() => {
    if (already) go(chatPath(already.id, already.setupDone ? '' : 'configurar'), true)
  }, [already])

  // Demo (#/demo): el chat de ejemplo, cargado una sola vez por idioma.
  const demo = route.view === 'demo'
  const demoChat = demo ? chats?.find((c) => c.sourceName === demoSource(lang)) : undefined
  const demoStarted = useRef(false)

  const run = async (file: File, extra?: Partial<ChatMeta>) => {
    setError(null)
    if (!/\.zip$/i.test(file.name) && file.type !== 'application/zip') {
      setError(t.notZip)
      return
    }
    try {
      const id = await importExport(file, setProgress)
      if (extra) await updateChat(id, extra)
      await refreshChats()
      go(chatPath(id, extra?.setupDone ? '' : 'configurar'), true)
    } catch (e) {
      setError(errText(e))
    } finally {
      setProgress(null)
    }
  }

  const runDrive = async (ref: DriveRef) => {
    setError(null)
    const ctrl = new AbortController()
    abort.current = ctrl
    setDl({ name: '', loaded: 0, total: 0 })
    let file: File
    try {
      file = await downloadFromDrive(ref, DRIVE_KEY, setDl, ctrl.signal)
    } catch (e) {
      if (!ctrl.signal.aborted) setError(errText(e))
      return
    } finally {
      setDl(null)
      abort.current = null
    }
    await run(file, { driveId: ref.id })
  }

  useEffect(() => {
    if (!demo || !chats) return
    if (demoChat) return go(chatPath(demoChat.id), true)
    if (demoStarted.current) return
    demoStarted.current = true
    setProgress({ phase: 'abriendo', done: 0, total: 1 })
    fetchDemo(lang)
      .then(({ file, extra }) => run(file, extra))
      .catch((e: unknown) => {
        setProgress(null)
        setError(errText(e))
      })
    // `run` cambia en cada render; sólo importa cuándo hay que empezar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, chats, demoChat, lang])

  const typed = link.trim() ? parseDriveLink(link) : null
  const direct = typed && !typed.folder ? directLink(typed) : ''

  const submitLink = () => {
    if (!typed) {
      setError(t.notDrive)
      return
    }
    void runDrive(typed)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(direct)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // El campo sigue permitiendo copiarlo a mano.
    }
  }

  const loadDevExport = async () => {
    const res = await fetch('/__dev/export.zip')
    if (!res.ok) return setError(t.noDevExport)
    const blob = await res.blob()
    await run(new File([blob], 'export-de-prueba.zip', { type: 'application/zip' }))
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrag(false)
    const f = e.dataTransfer.files[0]
    if (f) void run(f)
  }

  // En la demo, el progreso se ve desde el primer momento (no la pantalla de importar).
  const shown: ImportProgress | null = progress ?? (demo && !error ? { phase: 'abriendo', done: 0, total: 1 } : null)
  const pct = shown && shown.total ? Math.round((shown.done / shown.total) * 100) : 0
  const dlPct = dl && dl.total ? Math.round((dl.loaded / dl.total) * 100) : 0
  const busy = !!(shown || dl)

  return (
    <div className="import" onDragOver={(e) => (e.preventDefault(), setDrag(true))} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
      {!!chats?.length && !busy && (
        <button className="ic import-back" onClick={() => back('')} aria-label={t.back}>
          <IcBack />
        </button>
      )}
      {!busy && (
        <button className="btn-link import-lang" onClick={() => setPrefs({ lang: lang === 'es' ? 'en' : 'es' })}>
          {t.otherLang}
        </button>
      )}
      <div className={`import-card ${drag ? 'drag' : ''}`}>
        {dl ? (
          <div className="import-progress">
            <div className="spinner" />
            <p className="import-phase">{t.downloading}</p>
            {dl.name && <p className="import-file">{dl.name}</p>}
            <div className="bar">
              <span style={{ width: `${dlPct}%` }} />
            </div>
            <p className="import-count">
              {dl.total ? t.of(formatSize(dl.loaded), formatSize(dl.total)) : formatSize(dl.loaded)}
            </p>
            <button className="btn-link" onClick={() => abort.current?.abort()}>
              {t.cancel}
            </button>
          </div>
        ) : shown ? (
          <div className="import-progress">
            <div className="spinner" />
            <p className="import-phase">{t.phase[shown.phase]}</p>
            {shown.phase === 'multimedia' && (
              <>
                <div className="bar">
                  <span style={{ width: `${pct}%` }} />
                </div>
                <p className="import-count">{t.files(shown.done, shown.total)}</p>
              </>
            )}
            <p className="import-note">{t.local}</p>
          </div>
        ) : linked ? (
          <>
            <h1>{t.title}</h1>
            <p className="import-lead">{t.linkedLead}</p>
            <button className="btn-primary" onClick={() => void runDrive(linked)}>
              <IcDownload size={20} /> {t.loadChat}
            </button>
            {error && <p className="import-error">{error}</p>}
            <p className="import-note">{t.once}</p>
            <button className="btn-link" onClick={() => go('importar', true)}>
              {t.pickInstead}
            </button>
          </>
        ) : (
          <>
            <h1>{t.title}</h1>
            <p className="import-lead">{t.lead(<b>.zip</b>, <b>{t.exportChat}</b>)}</p>
            <button className="btn-primary" onClick={() => input.current?.click()}>
              <IcDownload size={20} /> {t.pickZip}
            </button>
            <input
              ref={input}
              type="file"
              accept=".zip,application/zip,application/x-zip-compressed,application/x-zip"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void run(f)
              }}
            />
            <p className="import-drop">{t.drop}</p>
            {DRIVE_KEY && (
              <form
                className="drive"
                onSubmit={(e) => {
                  e.preventDefault()
                  submitLink()
                }}
              >
                <label className="drive-label" htmlFor="drive-link">
                  {t.pasteDrive}
                </label>
                <div className="drive-row">
                  <input
                    id="drive-link"
                    className="field"
                    inputMode="url"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="https://drive.google.com/file/d/…"
                    value={link}
                    onChange={(e) => {
                      setLink(e.target.value)
                      setCopied(false)
                    }}
                  />
                  <button className="btn-secondary" type="submit" disabled={!link.trim()}>
                    {t.load}
                  </button>
                </div>
                <p className="drive-hint">{t.driveHint}</p>
                {direct && (
                  <div className="drive-direct">
                    <span className="drive-direct-label">
                      <IcLink size={16} /> {t.directLabel}
                    </span>
                    <div className="drive-row">
                      <input className="field" readOnly value={direct} onFocus={(e) => e.target.select()} />
                      {typeof navigator.clipboard?.writeText === 'function' && (
                        <button type="button" className="btn-secondary" onClick={() => void copy()}>
                          {copied ? t.copied : t.copy}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </form>
            )}
            {error && <p className="import-error">{error}</p>}
            <details className="howto">
              <summary>{t.howto}</summary>
              <div className="howto-cols">
                <div>
                  <h3>Android</h3>
                  <ol>
                    {[t.openChat, ...t.android(bold)].map((li, i) => (
                      <li key={i}>{li}</li>
                    ))}
                  </ol>
                </div>
                <div>
                  <h3>iPhone</h3>
                  <ol>
                    {[t.openChat, ...t.ios(bold)].map((li, i) => (
                      <li key={i}>{li}</li>
                    ))}
                  </ol>
                </div>
              </div>
            </details>
            <p className="import-note">{t.local}</p>
            {import.meta.env.DEV && (
              <button className="btn-link" onClick={() => void loadDevExport()}>
                {t.devExport}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
