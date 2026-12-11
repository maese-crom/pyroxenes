/**
 * Parser del .txt que genera la función oficial «Exportar chat» de WhatsApp.
 *
 * Formatos admitidos:
 *  - Android: `6/3/21, 10:15 - Autor: mensaje`
 *  - iPhone:  `[6/3/21, 10:15:22] Autor: mensaje`
 * Con fecha día/mes, mes/día o año/mes/día (se detecta), hora de 24 h o con
 * a. m./p. m., y textos de sistema en español, inglés, portugués, francés,
 * alemán e italiano.
 */
import { extOf, kindForFile } from './kinds'
import type { GeoLocation, Kind, Msg, ParsedChat, Poll } from './types'
import { callRecord } from './calls'

/** Marcas de dirección invisibles que WhatsApp mete en adjuntos y avisos. */
const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g
const ODD_SPACES = /[\u00a0\u202f\u2007]/g

const DATE = String.raw`(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})`
const TIME = String.raw`(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s?([ap])\.?\s?m\.?)?`
const ANDROID_RE = new RegExp(String.raw`^${DATE},?\s+${TIME}\s+[-–]\s(.*)$`, 'i')
const IOS_RE = new RegExp(String.raw`^\[${DATE},?\s+${TIME}\]\s(.*)$`, 'i')

interface Raw {
  a: number
  b: number
  c: number
  h: number
  mi: number
  s: number
  ap?: string
  rest: string
  extra: string[]
  ios: boolean
}

export function isHeaderLine(line: string): boolean {
  const l = line.replace(ODD_SPACES, ' ').replace(/^[\u200e\u200f\ufeff]+/, '')
  return IOS_RE.test(l) || ANDROID_RE.test(l)
}

function tokenize(text: string): Raw[] {
  const raws: Raw[] = []
  for (const original of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = original.replace(ODD_SPACES, ' ')
    const probe = line.replace(/^[\u200e\u200f\ufeff]+/, '')
    let ios = true
    let m = IOS_RE.exec(probe)
    if (!m) {
      ios = false
      m = ANDROID_RE.exec(probe)
    }
    if (m) {
      raws.push({
        a: +m[1],
        b: +m[2],
        c: +m[3],
        h: +m[4],
        mi: +m[5],
        s: m[6] ? +m[6] : 0,
        ap: m[7]?.toLowerCase(),
        rest: m[8],
        extra: [],
        ios,
      })
    } else if (raws.length) {
      raws[raws.length - 1].extra.push(line)
    }
  }
  return raws
}

type Order = ParsedChat['dateOrder']

function toTs(r: Raw, order: Order): number {
  let y: number, mo: number, d: number
  if (order === 'YMD') [y, mo, d] = [r.a, r.b, r.c]
  else if (order === 'MDY') [mo, d, y] = [r.a, r.b, r.c]
  else [d, mo, y] = [r.a, r.b, r.c]
  if (y < 100) y += 2000
  let h = r.h
  if (r.ap === 'p' && h < 12) h += 12
  if (r.ap === 'a' && h === 12) h = 0
  return new Date(y, mo - 1, d, h, r.mi, r.s).getTime()
}

function detectOrder(raws: Raw[]): Order {
  let firstBig = 0
  let secondBig = 0
  for (const r of raws) {
    if (r.a > 31) return 'YMD'
    if (r.a > 12) firstBig++
    if (r.b > 12) secondBig++
  }
  if (firstBig) return 'DMY'
  if (secondBig) return 'MDY'
  // Ambiguo: nos quedamos con el orden que deja las fechas más ordenadas.
  const disorder = (o: Order) => {
    let n = 0
    let prev = -Infinity
    for (const r of raws) {
      const t = toTs(r, o)
      if (t < prev) n++
      prev = t
    }
    return n
  }
  return disorder('MDY') < disorder('DMY') ? 'MDY' : 'DMY'
}

const SYSTEM_HINT =
  /(cambió|añadió|eliminó|salió|creó|se unió|cifrad|changed|added|removed|left|created|joined|encrypt|alterou|adicionou|saiu|criou|a modifié|a ajouté|hat .* geändert|ha cambiato)/i

/** Asistentes que escriben en el chat sin ser participantes. */
const BOT = /^meta ai$/i

/** Avisos que sólo existen en grupos: delatan un grupo aunque sólo escriban dos. */
const GROUP_HINT =
  /\b(?:grupo|group|groupe|gruppe|gruppo)\b|te añadió|añadió a\b|añadiste a\b|te eliminó|eliminó a\b|added you|\badded\b|removed you|se unió usando|joined using|salió\.?$|\bleft\.?$|cambió el asunto|changed the subject|adicionou|saiu\.?$/i

// ---------- Clasificación del cuerpo ----------

const EDITED_RE = /\s*<([^<>]{4,60})>\s*$/
const EDITED_WORD = /(edit|modific|bearbeit)/i
const ATTACH_ANDROID =
  /^(.+?)\s\((?:archivo adjunto|file attached|arquivo anexado|fichier joint|datei angehängt|file allegato|dosya ekli)\)$/i
const ATTACH_IOS = /<(?:adjunto|attached|anexo|anexado|pièce jointe|anhang|allegato|ek):\s*([^<>\n]+)>/i
/** Documento de iPhone: «Factura.pdf • 3 páginas» delante del adjunto. */
const DOC_META = /^(.+?)\s*•(?:\s*\d+\s+\p{L}+)?$/u
const OMITTED_ANDROID = /^<[^<>]*(?:omitid|omitted|ocult|omis|ausgeschlossen|omess|weggelassen)[^<>]*>$/i
const OMITTED_IOS =
  /^(?:(.*?)\s*)?\b(imagen|image|foto|photo|audio|video|vídeo|sticker|gif|documento|document|tarjeta de contacto|contact card)\s+(?:omitid[oa]|omitted|ocult[oa])$/i
const DELETED =
  /^(?:se eliminó este mensaje|eliminaste este mensaje|este mensaje fue eliminado|this message was deleted|you deleted this message|mensagem apagada|esta mensagem foi apagada|você apagou esta mensagem|ce message a été supprimé|vous avez supprimé ce message|diese nachricht wurde gelöscht|du hast diese nachricht gelöscht|questo messaggio è stato eliminato|hai eliminato questo messaggio)\.?$/i
const MISSED_CALL =
  /^(?:llamada(?: de voz)? perdida|videollamada perdida|llamada de video perdida|missed (?:voice|video) call|chamada (?:de voz |de vídeo )?perdida|appel (?:vocal |vidéo )?manqué|verpasster (?:sprach|video)?anruf|chiamata (?:vocale |video )?persa)/i
const LIVE_LOCATION =
  /^(?:ubicación en tiempo real compartida|live location shared|localização em tempo real compartilhada|position en direct partagée|live-standort geteilt|posizione in tempo reale condivisa)/i
const LOCATION_LINE =
  /^(?:ubicación|location|localização|localisation|standort|posizione|lokasi|konum)\s*:\s*(https?:\/\/\S+)$/i
const POLL_HEAD = /^(?:encuesta|poll|enquete|sondage|umfrage|sondaggio):$/i
const POLL_OPTION = /^(?:opción|option|opção|opzione):\s(.*)\s\((\d+)\s[^)]+\)$/i
const ENCRYPTION = /(cifrad|end-to-end|encrypt|criptografad|chiffr|verschlüssel|crittografa)/i

const OMITTED_TYPES: Record<string, string> = {
  imagen: 'image',
  image: 'image',
  foto: 'image',
  photo: 'image',
  audio: 'audio',
  video: 'video',
  vídeo: 'video',
  sticker: 'sticker',
  gif: 'gif',
  documento: 'document',
  document: 'document',
  'tarjeta de contacto': 'contact',
  'contact card': 'contact',
}

function parseCoords(url: string): { lat: number; lng: number } | null {
  const m = /[?&]q=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(url) ?? /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url)
  return m ? { lat: +m[1], lng: +m[2] } : null
}

type Classified = Omit<Msg, 'id' | 'ts' | 'author'>

export function classify(rawBody: string): Classified {
  let body = rawBody.replace(BIDI, '')
  let edited: boolean | undefined
  const em = EDITED_RE.exec(body)
  // Un adjunto de iPhone («<adjunto: foto-editada.jpg>») no es la marca de editado.
  if (em && EDITED_WORD.test(em[1]) && !ATTACH_IOS.test(em[0])) {
    edited = true
    body = body.slice(0, em.index)
  }
  const out = (c: Classified): Classified => (edited ? { ...c, edited } : c)
  if (!body.trim()) return out({ kind: 'empty' })

  const lines = body.split('\n')
  const first = lines[0].trim()
  const rest = lines.slice(1).join('\n').trim() || undefined

  let m = ATTACH_ANDROID.exec(first)
  if (m) return out({ kind: 'attachment', file: m[1].trim(), text: rest })
  // iPhone pone en la misma línea, delante del adjunto, el pie de foto o
  // (en documentos) «nombre • 3 páginas». Lo que lo rodea es su texto.
  m = ATTACH_IOS.exec(body)
  if (m) {
    const around = [body.slice(0, m.index), body.slice(m.index + m[0].length)]
      .map((s) => s.trim())
      .filter(Boolean)
      .join('\n')
    return out({ kind: 'attachment', file: m[1].trim(), text: around || undefined })
  }

  if (OMITTED_ANDROID.test(first)) return out({ kind: 'omitted', omitted: 'media', text: rest })
  m = OMITTED_IOS.exec(first)
  if (m) {
    const type = OMITTED_TYPES[m[2].toLowerCase()] ?? 'media'
    const title = m[1]?.replace(/\s*•.*$/, '').trim() || undefined
    return out({ kind: 'omitted', omitted: type, title, text: rest })
  }

  if (DELETED.test(body.trim())) return out({ kind: 'deleted' })
  if (body.trim() === 'null') return out({ kind: 'viewOnce' })
  if (MISSED_CALL.test(first)) return out({ kind: 'missedCall', video: /video|vídeo/i.test(first) || undefined })
  if (LIVE_LOCATION.test(first)) return out({ kind: 'liveLocation', text: rest })

  const last = lines[lines.length - 1].trim()
  m = LOCATION_LINE.exec(last)
  if (m) {
    const coords = parseCoords(m[1])
    if (coords) {
      const before = lines.slice(0, -1).map((l) => l.trim()).filter(Boolean)
      const loc: GeoLocation = { ...coords, url: m[1], name: before[0], address: before[1] }
      return out({ kind: 'location', loc })
    }
  }

  if (POLL_HEAD.test(first) && lines.length > 2) {
    const poll: Poll = { question: lines[1].trim(), options: [] }
    for (const l of lines.slice(2)) {
      const om = POLL_OPTION.exec(l.trim())
      if (om) poll.options.push({ text: om[1], votes: +om[2] })
    }
    if (poll.options.length) return out({ kind: 'poll', poll })
  }

  return out({ kind: 'text', text: body.replace(/\s+$/, '') })
}

/** Convierte un adjunto en su tipo definitivo según su extensión real. */
export function resolveAttachment(m: Msg, realExt?: string): Msg {
  if (m.kind !== 'attachment' || !m.file) return m
  const ext = realExt || extOf(m.file)
  const kind: Kind = kindForFile(m.file, ext)
  const res: Msg = { ...m, kind }
  if (kind === 'document') {
    // En el zip de iPhone el nombre lleva delante un número: «00005319-Factura.pdf».
    const shown = m.file.replace(/^\d{8}-/, '')
    const base = shown.replace(/\.[^.]*$/, '')
    let t = m.text?.trim()
    const meta = t && !t.includes('\n') ? DOC_META.exec(t) : null
    if (meta) t = meta[1].trim()
    const lower = t?.toLowerCase()
    if (t && (meta || lower === shown.toLowerCase() || lower === base.toLowerCase())) {
      res.title = lower === base.toLowerCase() && lower !== shown.toLowerCase() ? `${t}.${ext}` : t
      delete res.text
    } else {
      res.title = /\.$/.test(shown) || !extOf(shown) ? `${base}.${ext}` : shown
    }
  }
  return res
}

export function parseChat(text: string): ParsedChat {
  const raws = tokenize(text)
  const order = detectOrder(raws)
  const iosLines = raws.filter((r) => r.ios).length
  const format: ParsedChat['format'] = iosLines > raws.length / 2 ? 'ios' : 'android'

  // Autores candidatos: lo que va antes del primer ": ".
  const split = raws.map((r) => {
    const i = r.rest.indexOf(': ')
    if (i > 0 && i <= 80) return { cand: r.rest.slice(0, i), body: r.rest.slice(i + 2) }
    if (r.rest.endsWith(':') && r.rest.length <= 81) return { cand: r.rest.slice(0, -1), body: '' }
    return { cand: null, body: r.rest }
  })
  const counts = new Map<string, number>()
  for (const s of split) if (s.cand) counts.set(s.cand, (counts.get(s.cand) ?? 0) + 1)

  const messages: Msg[] = []
  const participants: string[] = []
  raws.forEach((r, idx) => {
    const { cand, body } = split[idx]
    const isAuthor = !!cand && ((counts.get(cand) ?? 0) >= 2 || !SYSTEM_HINT.test(cand))
    let author: string | null = isAuthor ? cand : null
    const fullBody = [isAuthor ? body : r.rest, ...r.extra].join('\n')
    let c = classify(fullBody)
    // iPhone: los avisos del sistema vienen "firmados" por el chat y empiezan con U+200E.
    // Excepción: el registro de llamadas, que va firmado por quien llamó.
    if (author && r.ios && c.kind === 'text' && /^\u200e/.test(fullBody)) {
      const call = callRecord(c.text ?? '')
      if (call) c = call
      else author = null
    }
    if (!author && c.kind === 'text') {
      c = { kind: ENCRYPTION.test(c.text ?? '') ? 'encryption' : 'system', text: c.text }
    }
    // Meta AI firma sus respuestas, pero no es un participante ni se puede elegir como «yo».
    if (author && !BOT.test(author) && !participants.includes(author)) participants.push(author)
    messages.push({ id: messages.length, ts: toTs(r, order), author, ...c })
  })

  // Los adjuntos se resuelven por extensión; el importador puede corregirlos.
  for (let i = 0; i < messages.length; i++) messages[i] = resolveAttachment(messages[i])

  const groupHint = messages.some((m) => m.kind === 'system' && GROUP_HINT.test(m.text ?? ''))
  return { messages, participants, format, dateOrder: order, groupHint }
}

/**
 * En un grupo no sabemos quién exportó. Los avisos hablan de él en segunda
 * persona («Fijaste», «Te añadió»), así que quien sale como sujeto de un aviso
 * no es él. Si sólo queda un candidato, ése es; si no, que elija el usuario.
 */
export function guessGroupExporter(messages: Msg[], participants: string[]): string | null {
  const longestFirst = [...participants].sort((a, b) => b.length - a.length)
  const named = new Set<string>()
  for (const m of messages) {
    if (m.kind !== 'system' || !m.text) continue
    const t = m.text.replace(/^[‎\s]+/, '')
    const who = longestFirst.find((p) => t.startsWith(`${p} `))
    if (who) named.add(who)
  }
  const left = participants.filter((p) => !named.has(p))
  return left.length === 1 ? left[0] : null
}

/** Nombre del chat a partir del nombre del .txt o del .zip exportado. */
export function titleFromFileName(name: string): string {
  return name
    .replace(/\.(txt|zip)$/i, '')
    .replace(
      /^(?:chat de whatsapp con|whatsapp chat with|whatsapp chat -|chat de whatsapp -|conversa do whatsapp com|conversa do whatsapp -|discussion whatsapp avec|whatsapp-chat mit|chat whatsapp con|chat di whatsapp con)\s*/i,
      '',
    )
    .trim()
}
