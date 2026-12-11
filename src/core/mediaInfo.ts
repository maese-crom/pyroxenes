/** Lectura barata de metadatos de los adjuntos durante la importación. */

const find = (buf: Uint8Array, pat: number[], from = 0, backwards = false): number => {
  const last = buf.length - pat.length
  for (let i = backwards ? Math.min(from, last) : from; backwards ? i >= 0 : i <= last; backwards ? i-- : i++) {
    let ok = true
    for (let j = 0; j < pat.length; j++) {
      if (buf[i + j] !== pat[j]) {
        ok = false
        break
      }
    }
    if (ok) return i
  }
  return -1
}

const OGGS = [0x4f, 0x67, 0x67, 0x53]
const OPUS_HEAD = [0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64]

/** Duración (s) de un Ogg Opus leyendo sólo cabecera y última página. */
export async function opusDuration(blob: Blob): Promise<number | undefined> {
  const head = new Uint8Array(await blob.slice(0, 1024).arrayBuffer())
  const h = find(head, OPUS_HEAD)
  const preSkip = h >= 0 ? head[h + 10] | (head[h + 11] << 8) : 0
  const tailStart = Math.max(0, blob.size - 65536)
  const tail = new Uint8Array(await blob.slice(tailStart).arrayBuffer())
  const view = new DataView(tail.buffer)
  let i = tail.length
  while ((i = find(tail, OGGS, i - 1, true)) >= 0) {
    if (i + 14 <= tail.length && tail[i + 4] === 0) {
      const lo = view.getUint32(i + 6, true)
      const hi = view.getUint32(i + 10, true)
      if (!(lo === 0xffffffff && hi === 0xffffffff)) {
        const granule = hi * 2 ** 32 + lo
        const secs = (granule - preSkip) / 48000
        if (secs > 0 && secs < 60 * 60 * 6) return secs
      }
    }
    if (i === 0) break
  }
  return undefined
}

export interface ImageInfo {
  w: number
  h: number
  thumb?: Blob
}

const THUMB_MAX = 720

async function canvasToBlob(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Blob | undefined> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })
  return new Promise((res) => canvas.toBlob((b) => res(b ?? undefined), 'image/jpeg', 0.8))
}

/** Dimensiones y miniatura (para que el chat vaya fluido con miles de fotos). */
export async function imageInfo(blob: Blob, makeThumb: boolean): Promise<ImageInfo | undefined> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(blob)
  } catch {
    return undefined
  }
  const info: ImageInfo = { w: bmp.width, h: bmp.height }
  const big = Math.max(bmp.width, bmp.height)
  if (makeThumb && (big > THUMB_MAX || blob.size > 250_000)) {
    const scale = Math.min(1, THUMB_MAX / big)
    const w = Math.round(bmp.width * scale)
    const h = Math.round(bmp.height * scale)
    const canvas: HTMLCanvasElement | OffscreenCanvas =
      typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
    if (ctx) {
      ctx.drawImage(bmp, 0, 0, w, h)
      info.thumb = await canvasToBlob(canvas)
    }
  }
  bmp.close()
  return info
}

/** Nº de páginas de un PDF sin librerías (puede fallar con PDFs comprimidos). */
export async function pdfPages(blob: Blob): Promise<number | undefined> {
  const text = new TextDecoder('latin1').decode(await blob.slice(0, Math.min(blob.size, 4_000_000)).arrayBuffer())
  let max = 0
  for (const m of text.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/g)) max = Math.max(max, +m[1])
  for (const m of text.matchAll(/\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)) max = Math.max(max, +m[1])
  if (max) return max
  const pages = text.match(/\/Type\s*\/Page(?!s)\b/g)?.length
  return pages || undefined
}

export interface VCard {
  name: string
  phones: string[]
}

export function parseVCard(text: string): VCard {
  const unfolded = text.replace(/\r?\n[ \t]/g, '')
  const fn = /^FN(?:;[^:]*)?:(.*)$/im.exec(unfolded)?.[1]?.trim()
  const n = /^N(?:;[^:]*)?:(.*)$/im.exec(unfolded)?.[1]
  const name = fn || n?.split(';').filter(Boolean).reverse().join(' ') || 'Contacto'
  const phones = [...unfolded.matchAll(/^(?:item\d+\.)?TEL[^:]*:(.*)$/gim)].map((m) => m[1].trim())
  return { name: name.replace(/\\,/g, ','), phones }
}
