/**
 * Carga de un export compartido en Google Drive («Cualquier persona con el enlace»).
 *
 * Las URLs de descarga normales de Drive no dejan que otra web lea el archivo (CORS), así
 * que se usa la API de Drive v3 con una clave de API restringida al dominio de esta web.
 * El archivo va de Google al dispositivo directamente, sin pasar por ningún servidor propio.
 */
import { l10n } from './i18n'

const S = l10n({
  es: {
    notShared:
      'No se encuentra el archivo. Comprueba que el enlace está completo y que el archivo está compartido como «Cualquier persona con el enlace».',
    keyInvalid: 'La clave de Google Drive configurada en esta web no es válida.',
    referrer: 'La clave de Google Drive no admite esta dirección web. Hay que añadirla a las restricciones de la clave.',
    serviceBlocked: 'La clave de Google no tiene permiso para usar Google Drive.',
    disabled: 'La API de Google Drive no está activada en el proyecto de la clave.',
    quota: 'Google ha limitado las descargas de este archivo por hoy. Prueba más tarde.',
    abusive: 'Google ha marcado el archivo como sospechoso y no deja descargarlo con un enlace.',
    rate: 'Demasiadas peticiones a Google Drive. Espera un momento y vuelve a intentarlo.',
    other: (status: number) => `Google Drive ha respondido con un error (${status}).`,
    network: 'No se ha podido conectar con Google Drive. Comprueba la conexión a internet.',
    folder: 'Ese enlace es de una carpeta. Comparte el archivo .zip, no la carpeta que lo contiene.',
    gdoc: 'Ese enlace es de un documento de Google, no del .zip que genera WhatsApp.',
  },
  en: {
    notShared:
      "File not found. Check that the link is complete and that the file is shared as “Anyone with the link”.",
    keyInvalid: "This site's Google Drive key is not valid.",
    referrer: "The Google Drive key doesn't allow this web address. It has to be added to the key's restrictions.",
    serviceBlocked: "The Google key isn't allowed to use Google Drive.",
    disabled: "The Google Drive API isn't enabled in the key's project.",
    quota: 'Google has limited downloads of this file for today. Try again later.',
    abusive: "Google has flagged this file as suspicious and won't allow downloading it with a link.",
    rate: 'Too many requests to Google Drive. Wait a moment and try again.',
    other: (status: number) => `Google Drive returned an error (${status}).`,
    network: "Couldn't connect to Google Drive. Check your internet connection.",
    folder: 'That link is for a folder. Share the .zip file, not the folder that contains it.',
    gdoc: 'That link is for a Google document, not the .zip file WhatsApp creates.',
  },
})

export interface DriveRef {
  id: string
  /** Clave extra que piden algunos archivos antiguos compartidos por enlace. */
  resourceKey?: string
  /** El enlace es de una carpeta, no de un archivo. */
  folder?: boolean
}

export interface DriveProgress {
  name: string
  loaded: number
  total: number
}

/** Clave de la API de Google (se fija al compilar, en `.env.local`). Vacía = sin Drive. */
export const DRIVE_KEY: string = (import.meta.env.VITE_GDRIVE_API_KEY ?? '').trim()

const ID_RE = /^[\w-]{20,}$/
const HOST_RE = /^(drive|docs|drive\.usercontent)\.google\.com$/

/** Extrae el id de cualquier enlace de Drive (o de un id suelto). `null` si no lo es. */
export function parseDriveLink(input: string): DriveRef | null {
  const s = input.trim()
  if (!s) return null
  if (ID_RE.test(s)) return { id: s }
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    return null
  }
  if (!HOST_RE.test(url.hostname)) return null
  const resourceKey = url.searchParams.get('resourcekey') ?? undefined
  const withKey = (r: DriveRef): DriveRef => (resourceKey ? { ...r, resourceKey } : r)
  const folder = url.pathname.match(/\/folders\/([\w-]{20,})/)
  if (folder) return withKey({ id: folder[1], folder: true })
  const path = url.pathname.match(/\/d\/([\w-]{20,})/)
  if (path) return withKey({ id: path[1] })
  const q = url.searchParams.get('id')
  if (q && ID_RE.test(q)) return withKey({ id: q })
  return null
}

/** Enlace a esta web que, al abrirlo, ofrece cargar ese archivo de Drive. */
export function directLink(ref: DriveRef, base = `${location.origin}${location.pathname}`): string {
  const q = new URLSearchParams({ drive: ref.id })
  if (ref.resourceKey) q.set('rk', ref.resourceKey)
  return `${base}#/importar?${q}`
}

/** Lee el enlace directo (`#/importar?drive=…`). */
export function refFromQuery(query: string | undefined): DriveRef | null {
  if (!query) return null
  const q = new URLSearchParams(query)
  const id = q.get('drive')
  if (!id || !ID_RE.test(id)) return null
  const rk = q.get('rk')
  return rk ? { id, resourceKey: rk } : { id }
}

/** Convierte un error de la API de Google en un mensaje para personas. */
export function driveErrorMessage(status: number, body: unknown): string {
  const err = (body as { error?: { message?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] } } | null)
    ?.error
  const reasons = [...(err?.errors ?? []), ...(err?.details ?? [])].map((e) => e.reason ?? '')
  const has = (...r: string[]) => r.some((x) => reasons.includes(x))
  const msg = err?.message ?? ''
  const t = S()

  if (has('API_KEY_INVALID') || /API key not valid/i.test(msg)) return t.keyInvalid
  if (has('API_KEY_HTTP_REFERRER_BLOCKED'))
    return t.referrer
  if (has('API_KEY_SERVICE_BLOCKED')) return t.serviceBlocked
  if (has('SERVICE_DISABLED', 'accessNotConfigured')) return t.disabled
  if (has('downloadQuotaExceeded')) return t.quota
  if (has('cannotDownloadAbusiveFile')) return t.abusive
  if (status === 429 || has('rateLimitExceeded', 'userRateLimitExceeded', 'RATE_LIMIT_EXCEEDED'))
    return t.rate
  // Sin permiso para leerlo: no está compartido como «Cualquier persona con el enlace».
  if (status === 404 || status === 403 || has('notFound', 'ACCESS_DENIED', 'forbidden', 'insufficientFilePermissions'))
    return t.notShared
  return t.other(status)
}

async function call(url: string, headers: HeadersInit, signal?: AbortSignal): Promise<Response> {
  let res: Response
  try {
    // La restricción de la clave por sitio web necesita que viaje el origen de la página.
    res = await fetch(url, { headers, signal, referrerPolicy: 'strict-origin' })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new Error(S().network, { cause: e })
  }
  if (!res.ok) {
    let body: unknown = null
    try {
      body = await res.json()
    } catch {
      // sin cuerpo JSON
    }
    throw new Error(driveErrorMessage(res.status, body))
  }
  return res
}

/** Descarga el archivo de Drive y lo devuelve como `File`, listo para importar. */
export async function downloadFromDrive(
  ref: DriveRef,
  apiKey: string,
  onProgress: (p: DriveProgress) => void,
  signal?: AbortSignal,
): Promise<File> {
  if (ref.folder) throw new Error(S().folder)
  const headers: HeadersInit = ref.resourceKey ? { 'X-Goog-Drive-Resource-Keys': `${ref.id}/${ref.resourceKey}` } : {}
  const base = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(ref.id)}`
  const url = (params: string) => `${base}?${params}&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`

  const info = (await (await call(url('fields=name,size,mimeType'), headers, signal)).json()) as {
    name?: string
    size?: string
    mimeType?: string
  }
  if (info.mimeType === 'application/vnd.google-apps.folder')
    throw new Error(S().folder)
  if (info.mimeType?.startsWith('application/vnd.google-apps.'))
    throw new Error(S().gdoc)

  const name = info.name || 'chat.zip'
  const total = Number(info.size) || 0
  onProgress({ name, loaded: 0, total })

  const res = await call(url('alt=media'), headers, signal)
  let blob: Blob
  if (res.body) {
    let loaded = 0
    let last = 0
    const counted = res.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, ctrl) {
          loaded += chunk.byteLength
          const now = Date.now()
          if (now - last > 120 || loaded === total) {
            last = now
            onProgress({ name, loaded, total })
          }
          ctrl.enqueue(chunk)
        },
      }),
    )
    // Response.blob() deja que el navegador guarde archivos grandes sin duplicarlos en memoria.
    blob = await new Response(counted).blob()
  } else blob = await res.blob()
  onProgress({ name, loaded: blob.size, total: total || blob.size })
  return new File([blob], name, { type: 'application/zip' })
}
