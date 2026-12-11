import { resolveLang } from './i18n'
import type { Kind } from './types'

const IMAGE = new Set(['jpg', 'jpeg', 'png', 'gif', 'heic', 'heif', 'bmp', 'avif'])
const VIDEO = new Set(['mp4', '3gp', 'mov', 'm4v', 'webm', 'mkv', 'avi'])
const AUDIO = new Set(['mp3', 'm4a', 'aac', 'wav', 'amr', 'flac', 'oga', '3ga', 'wma'])
const VOICE = new Set(['opus', 'ogg'])

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  '3gp': 'video/3gpp',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  opus: 'audio/ogg',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  amr: 'audio/amr',
  flac: 'audio/flac',
  pdf: 'application/pdf',
  vcf: 'text/vcard',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  zip: 'application/zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  apk: 'application/vnd.android.package-archive',
}

export function extOf(name: string): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(name)
  return m ? m[1].toLowerCase() : ''
}

export function mimeFor(ext: string): string {
  return MIME[ext] ?? 'application/octet-stream'
}

/** Deduce la extensión real a partir de los primeros bytes del archivo. */
export function sniffExt(b: Uint8Array): string {
  const s = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n))
  if (s(0, 4) === '%PDF') return 'pdf'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b[0] === 0x89 && s(1, 3) === 'PNG') return 'png'
  if (s(0, 4) === 'GIF8') return 'gif'
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'webp'
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WAVE') return 'wav'
  if (s(0, 4) === 'OggS') return 'opus'
  if (s(4, 4) === 'ftyp') {
    const brand = s(8, 4)
    if (brand === 'M4A ') return 'm4a'
    if (brand === 'qt  ') return 'mov'
    if (brand.startsWith('hei') || brand === 'mif1') return 'heic'
    return 'mp4'
  }
  if (s(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'mp3'
  if (s(0, 11).toUpperCase() === 'BEGIN:VCARD') return 'vcf'
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return 'zip'
  return ''
}

/** Tipo de burbuja según el nombre y la extensión del adjunto. */
export function kindForFile(name: string, ext: string): Kind {
  const up = name.toUpperCase()
  if (VOICE.has(ext)) return up.startsWith('AUD-') ? 'audio' : 'voice'
  if (ext === 'webp' || ext === 'was' || up.includes('STICKER') || up.startsWith('STK-')) return 'sticker'
  if (IMAGE.has(ext)) return 'image'
  if (VIDEO.has(ext)) return /(^|-)GIF(-|$)/.test(up) ? 'gif' : 'video'
  if (AUDIO.has(ext)) return 'audio'
  if (ext === 'vcf') return 'contact'
  return 'document'
}

/** Etiqueta y color del icono de documento, como en WhatsApp. */
export function docBadge(ext: string): { label: string; color: string } {
  const e = ext.toLowerCase()
  if (e === 'pdf') return { label: 'PDF', color: '#e5252a' }
  if (['doc', 'docx', 'odt', 'rtf'].includes(e)) return { label: e.toUpperCase(), color: '#2b78e4' }
  if (['xls', 'xlsx', 'ods', 'csv'].includes(e)) return { label: e.toUpperCase(), color: '#1e9d5b' }
  if (['ppt', 'pptx', 'odp', 'key'].includes(e)) return { label: e.toUpperCase(), color: '#e3692e' }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(e)) return { label: e.toUpperCase(), color: '#757778' }
  if (e === 'apk') return { label: 'APK', color: '#3ddc84' }
  return { label: e ? e.toUpperCase().slice(0, 4) : 'DOC', color: '#757778' }
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`
  const mb = bytes / (1024 * 1024)
  const dec = resolveLang() === 'es' ? ',' : '.'
  return `${mb < 10 ? mb.toFixed(1).replace('.', dec) : Math.round(mb)} MB`
}
