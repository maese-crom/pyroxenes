import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { directLink, downloadFromDrive, driveErrorMessage, parseDriveLink, refFromQuery } from './drive'
import { parseHash } from './router'

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz_0123-45'

// Los mensajes se comprueban en español, sea cual sea el idioma de la máquina.
const spanish = () => vi.stubGlobal('navigator', { language: 'es-ES', languages: ['es-ES'] })
beforeEach(spanish)

describe('parseDriveLink', () => {
  it.each([
    `https://drive.google.com/file/d/${ID}/view?usp=sharing`,
    `https://drive.google.com/file/d/${ID}/view?usp=drive_link`,
    `https://drive.google.com/file/u/1/d/${ID}/view`,
    `https://drive.google.com/open?id=${ID}`,
    `https://drive.google.com/uc?export=download&id=${ID}`,
    `https://drive.usercontent.google.com/download?id=${ID}&export=download`,
    `drive.google.com/file/d/${ID}/view`,
    `  ${ID}  `,
  ])('reconoce %s', (link) => {
    expect(parseDriveLink(link)).toEqual({ id: ID })
  })

  it('conserva la resourcekey', () => {
    expect(parseDriveLink(`https://drive.google.com/file/d/${ID}/view?usp=sharing&resourcekey=0-abcDEF_12`)).toEqual({
      id: ID,
      resourceKey: '0-abcDEF_12',
    })
  })

  it('marca las carpetas', () => {
    expect(parseDriveLink(`https://drive.google.com/drive/folders/${ID}?usp=sharing`)).toEqual({ id: ID, folder: true })
  })

  it.each(['', 'hola', 'https://example.com/file/d/' + ID, 'https://drive.google.com/drive/my-drive'])('rechaza %s', (s) => {
    expect(parseDriveLink(s)).toBeNull()
  })
})

describe('enlace directo', () => {
  it('ida y vuelta por la ruta #/importar?drive=…', () => {
    const url = directLink({ id: ID, resourceKey: '0-abc' }, 'https://ejemplo.test/')
    expect(url).toBe(`https://ejemplo.test/#/importar?drive=${ID}&rk=0-abc`)
    const route = parseHash(url.slice(url.indexOf('#')))
    expect(route.view).toBe('import')
    expect(refFromQuery(route.arg)).toEqual({ id: ID, resourceKey: '0-abc' })
  })

  it('#/importar sin consulta sigue funcionando', () => {
    expect(parseHash('#/importar')).toEqual({ chatId: null, view: 'import' })
    expect(refFromQuery(undefined)).toBeNull()
    expect(refFromQuery('drive=corto')).toBeNull()
  })
})

describe('driveErrorMessage', () => {
  const body = (reason: string, message = '') => ({ error: { message, errors: [{ reason }], details: [{ reason }] } })

  it('clave restringida a otro sitio', () => {
    expect(driveErrorMessage(403, body('API_KEY_HTTP_REFERRER_BLOCKED'))).toMatch(/no admite esta dirección/)
  })
  it('clave no válida', () => {
    expect(driveErrorMessage(400, body('badRequest', 'API key not valid. Please pass a valid API key.'))).toMatch(/no es válida/)
  })
  it('API sin activar', () => {
    expect(driveErrorMessage(403, body('SERVICE_DISABLED'))).toMatch(/no está activada/)
  })
  it('archivo no compartido', () => {
    expect(driveErrorMessage(404, body('notFound'))).toMatch(/Cualquier persona con el enlace/)
    expect(driveErrorMessage(403, body('ACCESS_DENIED'))).toMatch(/Cualquier persona con el enlace/)
    expect(driveErrorMessage(400, body('ACCESS_DENIED'))).toMatch(/Cualquier persona con el enlace/)
  })
  it('cuota de descargas', () => {
    expect(driveErrorMessage(403, body('downloadQuotaExceeded'))).toMatch(/limitado las descargas/)
  })
  it('sin cuerpo', () => {
    expect(driveErrorMessage(500, null)).toMatch(/\(500\)/)
  })
})

describe('downloadFromDrive', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    spanish()
  })

  it('descarga con progreso y devuelve un File con el nombre original', async () => {
    const bytes = new Uint8Array(300_000).fill(7)
    const urls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        urls.push(url)
        if (url.includes('fields=')) {
          return Response.json({ name: 'Chat de WhatsApp con Ana.zip', size: String(bytes.length), mimeType: 'application/zip' })
        }
        return new Response(
          new ReadableStream({
            start(c) {
              for (let i = 0; i < bytes.length; i += 65_536) c.enqueue(bytes.slice(i, i + 65_536))
              c.close()
            },
          }),
        )
      }),
    )
    const progress: number[] = []
    const file = await downloadFromDrive({ id: ID }, 'CLAVE', (p) => progress.push(p.loaded))
    expect(file.name).toBe('Chat de WhatsApp con Ana.zip')
    expect(file.size).toBe(bytes.length)
    expect(progress.at(-1)).toBe(bytes.length)
    expect(urls[0]).toContain(`/files/${ID}?fields=`)
    expect(urls[1]).toContain('alt=media')
    expect(urls.every((u) => u.includes('key=CLAVE'))).toBe(true)
  })

  it('envía la resourcekey en la cabecera', async () => {
    const fetchMock = vi.fn(async () => Response.json({ error: { code: 404, errors: [{ reason: 'notFound' }] } }, { status: 404 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(downloadFromDrive({ id: ID, resourceKey: '0-xyz' }, 'K', () => {})).rejects.toThrow(/Cualquier persona/)
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit
    expect(init.headers).toEqual({ 'X-Goog-Drive-Resource-Keys': `${ID}/0-xyz` })
  })

  it('rechaza carpetas y documentos de Google', async () => {
    await expect(downloadFromDrive({ id: ID, folder: true }, 'K', () => {})).rejects.toThrow(/carpeta/)
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ name: 'Notas', mimeType: 'application/vnd.google-apps.document' })))
    await expect(downloadFromDrive({ id: ID }, 'K', () => {})).rejects.toThrow(/documento de Google/)
  })

  it('error de red con mensaje claro', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(downloadFromDrive({ id: ID }, 'K', () => {})).rejects.toThrow(/conexión/)
  })
})
