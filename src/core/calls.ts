/**
 * Registro de llamadas que incluye el export de WhatsApp en iPhone, p. ej.
 * «Videollamada. 4 min», «Llamada. 30 s», «Videollamada. Sin respuesta» o
 * «Error en la llamada. Reintentar». Llegan con el formato de un aviso (empiezan
 * con U+200E) pero firmados por quien hizo la llamada, así que conservan el autor.
 */
const CALL_LOG =
  /^(videollamada|llamada(?: de voz)?|video call|voice call|call|videochamada|chamada de vídeo|chamada de voz|chamada|appel vidéo|appel vocal|appel|videoanruf|sprachanruf|anruf|videochiamata|chiamata vocale|chiamata)\.\s+(\S.*)$/i
const CALL_ERROR = /^(error en la llamada|call failed)\b/i
const NO_ANSWER = /^(?:sin respuesta|no answer|sem resposta|pas de réponse|keine antwort|nessuna risposta)$/i

export interface CallRecord {
  kind: 'call'
  video?: boolean
  /** Lo que sigue al tipo de llamada: duración, «Sin respuesta», error… */
  text: string
}

/** Reconoce una línea del registro de llamadas (ya sin marcas de dirección). */
export function callRecord(text: string): CallRecord | null {
  const t = text.trim()
  if (!t || t.includes('\n')) return null
  const m = CALL_LOG.exec(t)
  if (m) return { kind: 'call', video: /v[ií]d/i.test(m[1]) || undefined, text: m[2].trim() }
  const e = CALL_ERROR.exec(t)
  if (e) return { kind: 'call', text: e[1] }
  return null
}

/** La llamada no se contestó: para quien la recibió es una llamada perdida. */
export const isNoAnswer = (detail?: string) => !!detail && NO_ANSWER.test(detail.trim())

/** La llamada falló («Error en la llamada»). */
export const isCallError = (detail?: string) => !!detail && CALL_ERROR.test(detail.trim())
