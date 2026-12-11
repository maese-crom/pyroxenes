/**
 * Carga de un export compartido en Google Drive («Cualquier persona con el enlace»).
 *
 * Las URLs de descarga normales de Drive no dejan que otra web lea el archivo (CORS), así
 * que se usa la API de Drive v3 con una clave de API restringida al dominio de esta web.
 * El archivo va de Google al dispositivo directamente, sin pasar por ningún servidor propio.
 */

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

const NOT_SHARED =
  'No se encuentra el archivo. Comprueba que el enlace está completo y que el archivo está compartido como «Cualquier persona con el enlace».'

/** Convierte un error de la API de Google en un mensaje para personas. */
export function driveErrorMessage(status: number, body: unknown): string {
  const err = (body as { error?: { message?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] } } | null)
    ?.error
  const reasons = [...(err?.errors ?? []), ...(err?.details ?? [])].map((e) => e.reason ?? '')
  const has = (...r: string[]) => r.some((x) => reasons.includes(x))
  const msg = err?.message ?? ''

  if (has('API_KEY_INVALID') || /API key not valid/i.test(msg)) return 'La clave de Google Drive configurada en esta web no es válida.'
  if (has('API_KEY_HTTP_REFERRER_BLOCKED'))
    return 'La clave de Google Drive no admite esta dirección web. Hay que añadirla a las restricciones de la clave.'
  if (has('API_KEY_SERVICE_BLOCKED')) return 'La clave de Google no tiene permiso para usar Google Drive.'
  if (has('SERVICE_DISABLED', 'accessNotConfigured')) return 'La API de Google Drive no está activada en el proyecto de la clave.'
  if (has('downloadQuotaExceeded')) return 'Google ha limitado las descargas de este archivo por hoy. Prueba más tarde.'
  if (has('cannotDownloadAbusiveFile')) return 'Google ha marcado el archivo como sospechoso y no deja descargarlo con un enlace.'
  if (status === 429 || has('rateLimitExceeded', 'userRateLimitExceeded', 'RATE_LIMIT_EXCEEDED'))
    return 'Demasiadas peticiones a Google Drive. Espera un momento y vuelve a intentarlo.'
  if (status === 404 || status === 403 || has('notFound')) return NOT_SHARED
  return `Google Drive ha respondido con un error (${status}).`
}

async function call(url: string, headers: HeadersInit, signal?: AbortSignal): Promise<Response> {
  let res: Response
  try {
    // La restricción de la clave por sitio web necesita que viaje el origen de la página.
    res = await fetch(url, { headers, signal, referrerPolicy: 'strict-origin' })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new Error('No se ha podido conectar con Google Drive. Comprueba la conexión a internet.', { cause: e })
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
  if (ref.folder) throw new Error('Ese enlace es de una carpeta. Comparte el archivo .zip, no la carpeta que lo contiene.')
  const headers: HeadersInit = ref.resourceKey ? { 'X-Goog-Drive-Resource-Keys': `${ref.id}/${ref.resourceKey}` } : {}
  const base = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(ref.id)}`
  const url = (params: string) => `${base}?${params}&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`

  const info = (await (await call(url('fields=name,size,mimeType'), headers, signal)).json()) as {
    name?: string
    size?: string
    mimeType?: string
  }
  if (info.mimeType === 'application/vnd.google-apps.folder')
    throw new Error('Ese enlace es de una carpeta. Comparte el archivo .zip, no la carpeta que lo contiene.')
  if (info.mimeType?.startsWith('application/vnd.google-apps.'))
    throw new Error('Ese enlace es de un documento de Google, no del .zip que genera WhatsApp.')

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
