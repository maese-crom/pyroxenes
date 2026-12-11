import { useEffect, useRef, useState, type DragEvent } from 'react'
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
import { importExport, type ImportProgress } from '../core/importer'
import { formatSize } from '../core/kinds'
import { back, chatPath, go, useRoute } from '../core/router'
import type { ChatMeta } from '../core/types'
import { IcBack, IcDownload, IcLink } from './icons'

const PHASE: Record<ImportProgress['phase'], string> = {
  abriendo: 'Abriendo el archivo…',
  leyendo: 'Leyendo la conversación…',
  multimedia: 'Guardando fotos, audios y documentos…',
  guardando: 'Terminando…',
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function ImportScreen() {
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

  const run = async (file: File, extra?: Partial<ChatMeta>) => {
    setError(null)
    if (!/\.zip$/i.test(file.name) && file.type !== 'application/zip') {
      setError('Elige el archivo .zip que genera WhatsApp al exportar el chat.')
      return
    }
    try {
      const id = await importExport(file, setProgress)
      if (extra) await updateChat(id, extra)
      await refreshChats()
      go(chatPath(id, 'configurar'), true)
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

  const typed = link.trim() ? parseDriveLink(link) : null
  const direct = typed && !typed.folder ? directLink(typed) : ''

  const submitLink = () => {
    if (!typed) {
      setError('Ese enlace no parece de Google Drive. Cópialo desde Drive con «Compartir» › «Copiar enlace».')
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
    if (!res.ok) return setError('No hay export de prueba (define DEV_EXPORT al arrancar).')
    const blob = await res.blob()
    await run(new File([blob], 'export-de-prueba.zip', { type: 'application/zip' }))
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrag(false)
    const f = e.dataTransfer.files[0]
    if (f) void run(f)
  }

  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  const dlPct = dl && dl.total ? Math.round((dl.loaded / dl.total) * 100) : 0
  const busy = !!(progress || dl)

  return (
    <div className="import" onDragOver={(e) => (e.preventDefault(), setDrag(true))} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
      {!!chats?.length && !busy && (
        <button className="ic import-back" onClick={() => back('')} aria-label="Atrás">
          <IcBack />
        </button>
      )}
      <div className={`import-card ${drag ? 'drag' : ''}`}>
        {dl ? (
          <div className="import-progress">
            <div className="spinner" />
            <p className="import-phase">Descargando de Google Drive…</p>
            {dl.name && <p className="import-file">{dl.name}</p>}
            <div className="bar">
              <span style={{ width: `${dlPct}%` }} />
            </div>
            <p className="import-count">
              {dl.total ? `${formatSize(dl.loaded)} de ${formatSize(dl.total)}` : formatSize(dl.loaded)}
            </p>
            <button className="btn-link" onClick={() => abort.current?.abort()}>
              Cancelar
            </button>
          </div>
        ) : progress ? (
          <div className="import-progress">
            <div className="spinner" />
            <p className="import-phase">{PHASE[progress.phase]}</p>
            {progress.phase === 'multimedia' && (
              <>
                <div className="bar">
                  <span style={{ width: `${pct}%` }} />
                </div>
                <p className="import-count">
                  {progress.done} de {progress.total} archivos
                </p>
              </>
            )}
            <p className="import-note">Todo se procesa en este dispositivo. Nada se sube a internet.</p>
          </div>
        ) : linked ? (
          <>
            <h1>Recupera una conversación</h1>
            <p className="import-lead">
              Este enlace trae una conversación de WhatsApp guardada en Google Drive. Toca el botón para descargarla y verla
              aquí, con sus fotos y audios.
            </p>
            <button className="btn-primary" onClick={() => void runDrive(linked)}>
              <IcDownload size={20} /> Cargar conversación
            </button>
            {error && <p className="import-error">{error}</p>}
            <p className="import-note">Se descarga una sola vez y queda guardada en este dispositivo. Mejor con wifi.</p>
            <button className="btn-link" onClick={() => go('importar', true)}>
              Elegir un archivo .zip en su lugar
            </button>
          </>
        ) : (
          <>
            <h1>Recupera una conversación</h1>
            <p className="import-lead">
              Carga el archivo <b>.zip</b> que genera WhatsApp con la opción <b>Exportar chat</b> y la conversación se verá
              aquí igual que en WhatsApp, con sus fotos y audios.
            </p>
            <button className="btn-primary" onClick={() => input.current?.click()}>
              <IcDownload size={20} /> Elegir archivo .zip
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
            <p className="import-drop">o arrástralo a esta ventana</p>
            {DRIVE_KEY && (
              <form
                className="drive"
                onSubmit={(e) => {
                  e.preventDefault()
                  submitLink()
                }}
              >
                <label className="drive-label" htmlFor="drive-link">
                  o pega el enlace de Google Drive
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
                    Cargar
                  </button>
                </div>
                <p className="drive-hint">
                  Compártelo como «Cualquier persona con el enlace». Cuando termine de cargar puedes dejar de compartirlo: la
                  copia queda en este dispositivo.
                </p>
                {direct && (
                  <div className="drive-direct">
                    <span className="drive-direct-label">
                      <IcLink size={16} /> Enlace directo para enviárselo a otra persona:
                    </span>
                    <div className="drive-row">
                      <input className="field" readOnly value={direct} onFocus={(e) => e.target.select()} />
                      {typeof navigator.clipboard?.writeText === 'function' && (
                        <button type="button" className="btn-secondary" onClick={() => void copy()}>
                          {copied ? 'Copiado' : 'Copiar'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </form>
            )}
            {error && <p className="import-error">{error}</p>}
            <details className="howto">
              <summary>¿Cómo se exporta un chat?</summary>
              <div className="howto-cols">
                <div>
                  <h3>Android</h3>
                  <ol>
                    <li>Abre el chat en WhatsApp.</li>
                    <li>
                      Toca <b>⋮</b> › <b>Más</b> › <b>Exportar chat</b>.
                    </li>
                    <li>
                      Elige <b>Incluir archivos</b>.
                    </li>
                    <li>Guarda el .zip (en Drive, por correo, etc.).</li>
                  </ol>
                </div>
                <div>
                  <h3>iPhone</h3>
                  <ol>
                    <li>Abre el chat en WhatsApp.</li>
                    <li>Toca el nombre del contacto arriba.</li>
                    <li>
                      Baja hasta <b>Exportar chat</b> › <b>Adjuntar archivos</b>.
                    </li>
                    <li>Guárdalo en Archivos.</li>
                  </ol>
                </div>
              </div>
            </details>
            <p className="import-note">Todo se procesa en este dispositivo. Nada se sube a internet.</p>
            {import.meta.env.DEV && (
              <button className="btn-link" onClick={() => void loadDevExport()}>
                Cargar export de prueba (desarrollo)
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
