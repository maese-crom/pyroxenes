// ---------- Emojis grandes ----------
const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('es', { granularity: 'grapheme' }) : null
const ONLY_EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\p{Regional_Indicator}|\u200d|\ufe0f|\u20e3|\s)+$/u
const HAS_PICTO = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u

/** Nº de emojis (1-3) si el mensaje es sólo emojis; 0 si no. */
export function jumboCount(text: string | undefined): number {
  const t = text?.trim()
  if (!t || t.length > 40 || !ONLY_EMOJI.test(t) || !HAS_PICTO.test(t) || !segmenter) return 0
  const n = [...segmenter.segment(t.replace(/\s+/g, ''))].length
  return n <= 3 ? n : 0
}

// ---------- Búsqueda insensible a tildes ----------
const ACCENTS: Record<string, string> = {
  a: 'aáàäâã',
  e: 'eéèëê',
  i: 'iíìïî',
  o: 'oóòöôõ',
  u: 'uúùüû',
  n: 'nñ',
  c: 'cç',
}

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export function searchRegex(query: string): RegExp | null {
  const q = normalize(query.trim())
  if (!q) return null
  const body = [...q]
    .map((ch) => {
      const set = ACCENTS[ch]
      if (set) return `[${set}${set.toUpperCase()}]`
      return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    })
    .join('')
  return new RegExp(body, 'giu')
}
