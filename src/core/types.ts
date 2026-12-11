/** Tipos de mensaje que sabemos representar. */
export type Kind =
  | 'text'
  | 'system'
  | 'encryption'
  | 'image'
  | 'video'
  | 'gif'
  | 'voice'
  | 'audio'
  | 'sticker'
  | 'document'
  | 'contact'
  | 'omitted'
  | 'deleted'
  | 'location'
  | 'liveLocation'
  | 'missedCall'
  /** Llamada del registro de iPhone («Videollamada. 4 min»); `text` = duración o resultado. */
  | 'call'
  | 'viewOnce'
  | 'poll'
  | 'empty'
  /** Sólo durante el parseo: adjunto aún sin clasificar por su archivo. */
  | 'attachment'

export interface GeoLocation {
  lat: number
  lng: number
  url: string
  name?: string
  address?: string
}

export interface Poll {
  question: string
  options: { text: string; votes: number }[]
}

export interface Msg {
  id: number
  /** Marca de tiempo local en ms. */
  ts: number
  /** null = mensaje del sistema. */
  author: string | null
  kind: Kind
  /** Texto del mensaje o pie de foto. */
  text?: string
  /** Nombre del adjunto dentro del zip. */
  file?: string
  /** Título de un documento (lo que WhatsApp muestra como nombre). */
  title?: string
  edited?: boolean
  loc?: GeoLocation
  poll?: Poll
  /** Tipo de multimedia omitida cuando el export lo indica (iOS). */
  omitted?: string
  /** Llamada perdida de vídeo. */
  video?: boolean
}

export interface ParsedChat {
  messages: Msg[]
  participants: string[]
  format: 'android' | 'ios'
  dateOrder: 'DMY' | 'MDY' | 'YMD'
  /** Hay avisos que sólo salen en grupos («creó el grupo», «te añadió»…). */
  groupHint: boolean
}

export interface ChatMeta {
  id: string
  /** Nombre derivado del archivo exportado. */
  title: string
  sourceName: string
  importedAt: number
  format: 'android' | 'ios'
  participants: string[]
  /** Participante que "soy yo" (sus mensajes van a la derecha). */
  me: string | null
  /** Nombre que se muestra en la cabecera. */
  contactName: string
  /** Texto bajo el nombre (p. ej. "últ. vez hoy a las 21:50"). Vacío = nada. */
  status: string
  isGroup: boolean
  count: number
  firstTs: number
  lastTs: number
  missingMedia: number
  hidden: number
  avatar?: Blob
  myAvatar?: Blob
  wallpaper?: Blob
  setupDone: boolean
  /** Id del archivo de Google Drive del que se cargó, si vino de un enlace. */
  driveId?: string
  /** Último mensaje, para la lista de chats. */
  last?: { author: string | null; kind: Kind; text?: string; title?: string; duration?: number; video?: boolean }
}

export interface MediaMeta {
  /** `${chatId}/${name}` */
  key: string
  chatId: string
  name: string
  mime: string
  ext: string
  size: number
  kind: Kind
  w?: number
  h?: number
  duration?: number
  wave?: number[]
  pages?: number
  hasThumb?: boolean
}

export interface MediaBlob {
  key: string
  chatId: string
  blob: Blob
  thumb?: Blob
  poster?: Blob
}
