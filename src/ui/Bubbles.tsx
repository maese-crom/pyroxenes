import { memo, useEffect, useState, type ReactNode } from 'react'
import { isCallError, isNoAnswer } from '../core/calls'
import { dateChipLabel, durationLabel, timeLabel } from '../core/dates'
import type { Item } from '../core/items'
import { docBadge, extOf, formatSize } from '../core/kinds'
import { parseVCard, type VCard } from '../core/mediaInfo'
import { getMediaBlob, savePoster, useMediaUrl } from '../core/mediaStore'
import type { Msg } from '../core/types'
import { l10n, resolveLang } from '../core/i18n'
import { jumboCount } from '../core/textUtils'
import { useChatCtx } from './chatContext'
import {
  DefaultAvatar,
  IcBlock,
  IcCall,
  IcLiveLoc,
  IcLock,
  IcMissedCall,
  IcMissedVideo,
  IcPhoto,
  IcPin,
  IcPlay,
  IcVideo,
  Tail,
  Ticks,
} from './icons'
import { RichText } from './richText'
import { VoiceNote } from './VoiceNote'

const cls = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ')

const S = l10n({
  es: {
    edited: 'Editado',
    document: 'Documento',
    pages: (n: number) => (n === 1 ? '1 página' : `${n} páginas`),
    message: 'Mensaje',
    addContact: 'Añadir contacto',
    liveLocation: 'Ubicación en tiempo real',
    liveEnded: 'Ubicación en tiempo real finalizada',
    pollHint: 'Selecciona una opción.',
    viewVotes: 'Ver votos',
    videoCall: 'Videollamada',
    voiceCall: 'Llamada de voz',
    missedVideo: 'Videollamada perdida',
    missedVoice: 'Llamada de voz perdida',
    callBack: 'Toca para devolver la llamada',
    noAnswer: 'Sin respuesta',
    callFailed: 'Error en la llamada',
    deletedMine: 'Eliminaste este mensaje.',
    deletedTheirs: 'Se eliminó este mensaje.',
    opened: 'Abierto',
    learnMore: 'Más información',
    encryption:
      'Los mensajes y las llamadas están cifrados de extremo a extremo. Solo las personas en este chat pueden leerlos, escucharlos o compartirlos.',
    omitted: {
      image: 'Foto no disponible',
      video: 'Vídeo no disponible',
      audio: 'Audio no disponible',
      voice: 'Audio no disponible',
      sticker: 'Sticker no disponible',
      gif: 'GIF no disponible',
      document: 'Documento no disponible',
      contact: 'Contacto no disponible',
      media: 'Archivo multimedia no disponible',
    } as Record<string, string>,
  },
  en: {
    edited: 'Edited',
    document: 'Document',
    pages: (n: number) => (n === 1 ? '1 page' : `${n} pages`),
    message: 'Message',
    addContact: 'Add contact',
    liveLocation: 'Live location',
    liveEnded: 'Live location ended',
    pollHint: 'Select one',
    viewVotes: 'View votes',
    videoCall: 'Video call',
    voiceCall: 'Voice call',
    missedVideo: 'Missed video call',
    missedVoice: 'Missed voice call',
    callBack: 'Tap to call back',
    noAnswer: 'No answer',
    callFailed: 'Call failed',
    deletedMine: 'You deleted this message',
    deletedTheirs: 'This message was deleted',
    opened: 'Opened',
    learnMore: 'Learn more',
    encryption: 'Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.',
    omitted: {
      image: 'Photo unavailable',
      video: 'Video unavailable',
      audio: 'Audio unavailable',
      voice: 'Audio unavailable',
      sticker: 'Sticker unavailable',
      gif: 'GIF unavailable',
      document: 'Document unavailable',
      contact: 'Contact unavailable',
      media: 'Media unavailable',
    },
  },
})

// ---------- Hora + ticks ----------
function Meta({ m, mine, overlay }: { m: Msg; mine: boolean; overlay?: boolean }) {
  return (
    <span className={cls('meta', overlay && 'overlay')}>
      {m.edited && <span className="edited">{S().edited}</span>}
      <span className="time">{timeLabel(m.ts)}</span>
      {mine && <Ticks className="ticks" />}
    </span>
  )
}

/** Hueco invisible del ancho de la hora, para que el texto la rodee como en WhatsApp. */
function Spacer({ m, mine }: { m: Msg; mine: boolean }) {
  return (
    <span className="meta-spacer" aria-hidden="true">
      {m.edited && <span className="edited">{S().edited}</span>}
      <span className="time">{timeLabel(m.ts)}</span>
      {mine && <span className="ticks-space" />}
    </span>
  )
}

interface RowProps {
  mine: boolean
  first: boolean
  last: boolean
  flash?: boolean
  children: ReactNode
}

function Row({ mine, first, last, flash, children }: RowProps) {
  return <div className={cls('row', mine ? 'out' : 'in', first && 'first', last && 'last', flash && 'flash')}>{children}</div>
}

function Bubble({ m, mine, first, className, children }: { m: Msg; mine: boolean; first: boolean; className?: string; children: ReactNode }) {
  const ctx = useChatCtx()
  const showAuthor = ctx.chat.isGroup && !mine && first && m.author
  return (
    <div className={cls('bubble', className)}>
      <Tail side={mine ? 'out' : 'in'} />
      {showAuthor && (
        <div className="author" style={{ color: ctx.authorColor(m.author!) }}>
          {m.author}
        </div>
      )}
      {children}
    </div>
  )
}

function TextBody({ m, mine, text }: { m: Msg; mine: boolean; text: string }) {
  const { hl } = useChatCtx()
  return (
    <div className="txt">
      <RichText text={text} hl={hl} />
      <Spacer m={m} mine={mine} />
    </div>
  )
}

// ---------- Fotos y vídeos ----------
const ratioOf = (w?: number, h?: number) => (w && h ? Math.min(2, Math.max(0.75, w / h)) : 1)

function usePoster(file: string | undefined, enabled: boolean) {
  const ctx = useChatCtx()
  const poster = useMediaUrl(ctx.chatId, enabled ? file : undefined, 'poster')
  useEffect(() => {
    if (!enabled || !file || poster !== null) return
    let cancelled = false
    void (async () => {
      const blob = await getMediaBlob(ctx.chatId, file)
      if (!blob || cancelled) return
      const url = URL.createObjectURL(blob)
      const v = document.createElement('video')
      v.muted = true
      v.playsInline = true
      v.preload = 'auto'
      v.src = url
      try {
        await new Promise<void>((res, rej) => {
          v.onloadeddata = () => res()
          v.onerror = () => rej(new Error('video'))
        })
        v.currentTime = Math.min(0.5, (v.duration || 1) / 3)
        await new Promise<void>((res) => (v.onseeked = () => res()))
        const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight))
        const c = Object.assign(document.createElement('canvas'), { width: Math.round(v.videoWidth * scale), height: Math.round(v.videoHeight * scale) })
        c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
        const b = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.8))
        if (b && !cancelled) await savePoster(ctx.chatId, file, b)
      } catch {
        // Sin miniatura: se queda el fondo neutro.
      } finally {
        URL.revokeObjectURL(url)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [enabled, file, poster, ctx.chatId])
  return poster
}

function MediaBubble({ m, mine, first }: { m: Msg; mine: boolean; first: boolean }) {
  const ctx = useChatCtx()
  const info = ctx.media.get(m.file!)
  const isVideo = m.kind === 'video' || m.kind === 'gif'
  const thumb = useMediaUrl(ctx.chatId, isVideo ? undefined : m.file, 'thumb')
  const gifUrl = useMediaUrl(ctx.chatId, m.kind === 'gif' ? m.file : undefined, 'full')
  const poster = usePoster(m.file, m.kind === 'video')
  const [vDur, setVDur] = useState<number>()
  return (
    <Bubble m={m} mine={mine} first={first} className={cls('media', m.text && 'with-caption')}>
      <button className="media-box" style={{ aspectRatio: String(ratioOf(info?.w, info?.h)) }} onClick={() => ctx.openViewer(m.id)}>
        {m.kind === 'gif' && gifUrl ? (
          <video src={gifUrl} autoPlay loop muted playsInline />
        ) : (thumb ?? poster) ? (
          <img src={(thumb ?? poster)!} alt="" loading="lazy" decoding="async" draggable={false} />
        ) : (
          <span className="media-ph" />
        )}
        {m.kind === 'video' && (
          <>
            <span className="play-badge">
              <IcPlay size={30} />
            </span>
            <span className="vid-dur">
              <IcVideo size={16} /> {vDur ? durationLabel(vDur) : ''}
            </span>
            <VideoDuration file={m.file!} onDur={setVDur} />
          </>
        )}
        {m.kind === 'gif' && <span className="gif-badge">GIF</span>}
        {!m.text && <Meta m={m} mine={mine} overlay />}
      </button>
      {m.text && (
        <>
          <TextBody m={m} mine={mine} text={m.text} />
          <Meta m={m} mine={mine} />
        </>
      )}
    </Bubble>
  )
}

function VideoDuration({ file, onDur }: { file: string; onDur: (d: number) => void }) {
  const ctx = useChatCtx()
  const url = useMediaUrl(ctx.chatId, file, 'full')
  return url ? <video src={url} preload="metadata" className="hidden-probe" onLoadedMetadata={(e) => onDur(e.currentTarget.duration)} /> : null
}

function AlbumBubble({ ms, mine, first }: { ms: Msg[]; mine: boolean; first: boolean }) {
  const ctx = useChatCtx()
  const last = ms[ms.length - 1]
  return (
    <Bubble m={ms[0]} mine={mine} first={first} className="media album">
      <div className="album-grid">
        {ms.slice(0, 4).map((m, i) => (
          <AlbumCell key={m.id} m={m} more={i === 3 ? ms.length - 4 : 0} onOpen={() => ctx.openViewer(m.id)} />
        ))}
      </div>
      <Meta m={last} mine={mine} overlay />
    </Bubble>
  )
}

function AlbumCell({ m, more, onOpen }: { m: Msg; more: number; onOpen: () => void }) {
  const ctx = useChatCtx()
  const thumb = useMediaUrl(ctx.chatId, m.kind === 'image' ? m.file : undefined, 'thumb')
  const poster = usePoster(m.file, m.kind === 'video')
  const src = thumb ?? poster
  return (
    <button className="album-cell" onClick={onOpen}>
      {src ? <img src={src} alt="" loading="lazy" decoding="async" draggable={false} /> : <span className="media-ph" />}
      {m.kind === 'video' && (
        <span className="play-badge small">
          <IcPlay size={22} />
        </span>
      )}
      {more > 0 && <span className="album-more">+{more}</span>}
    </button>
  )
}

// ---------- Sticker ----------
function Sticker({ m, mine }: { m: Msg; mine: boolean }) {
  const ctx = useChatCtx()
  const url = useMediaUrl(ctx.chatId, m.file, 'full')
  return (
    <div className="sticker">
      {url ? <img src={url} alt="Sticker" draggable={false} /> : <span className="sticker-ph" />}
      <Meta m={m} mine={mine} overlay />
    </div>
  )
}

// ---------- Documento ----------
const VIEWABLE = new Set(['pdf', 'txt', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'mp4', 'mp3'])

export function DocIcon({ ext, size = 1 }: { ext: string; size?: number }) {
  const { label, color } = docBadge(ext)
  return (
    <svg viewBox="0 0 26 32" width={26 * size} height={32 * size} className="doc-ic" aria-hidden="true">
      <path d="M3 0h14l9 9v20a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3z" fill={color} />
      <path d="M17 0l9 9h-6a3 3 0 0 1-3-3z" fill="#fff" opacity=".35" />
      <text x="13" y="25" textAnchor="middle" fontSize={label.length > 3 ? 6 : 7} fontWeight="700" fill="#fff" fontFamily="inherit">
        {label}
      </text>
    </svg>
  )
}

function DocumentBubble({ m, mine, first }: { m: Msg; mine: boolean; first: boolean }) {
  const ctx = useChatCtx()
  const info = ctx.media.get(m.file!)
  const url = useMediaUrl(ctx.chatId, m.file, 'full')
  const ext = info?.ext || extOf(m.title ?? m.file ?? '')
  const title = m.title ?? m.file ?? S().document
  const sub = [
    info?.pages ? S().pages(info.pages) : null,
    docBadge(ext).label,
    info ? formatSize(info.size) : null,
  ]
    .filter(Boolean)
    .join(' • ')
  return (
    <Bubble m={m} mine={mine} first={first} className="doc">
      <a
        className="doc-box"
        href={url ?? undefined}
        target={VIEWABLE.has(ext) ? '_blank' : undefined}
        rel="noopener"
        download={VIEWABLE.has(ext) ? undefined : title}
      >
        <DocIcon ext={ext} />
        <span className="doc-main">
          <span className="doc-name">{title}</span>
          <span className="doc-sub">{sub}</span>
        </span>
      </a>
      {m.text ? <TextBody m={m} mine={mine} text={m.text} /> : <div className="doc-foot" />}
      <Meta m={m} mine={mine} />
    </Bubble>
  )
}

// ---------- Contacto ----------
function ContactBubble({ m, mine, first }: { m: Msg; mine: boolean; first: boolean }) {
  const ctx = useChatCtx()
  const url = useMediaUrl(ctx.chatId, m.file, 'full')
  const [card, setCard] = useState<VCard>()
  useEffect(() => {
    let alive = true
    if (m.file)
      void getMediaBlob(ctx.chatId, m.file).then(async (b) => {
        if (b && alive) setCard(parseVCard(await b.text()))
      })
    return () => {
      alive = false
    }
  }, [ctx.chatId, m.file])
  return (
    <Bubble m={m} mine={mine} first={first} className="contact">
      <div className="contact-top">
        <DefaultAvatar size={42} />
        <span className="contact-name">{card?.name ?? m.file?.replace(/\.vcf$/i, '')}</span>
      </div>
      <Meta m={m} mine={mine} />
      <div className="contact-actions">
        <span>{S().message}</span>
        <a href={url ?? undefined} download={m.file}>
          {S().addContact}
        </a>
      </div>
    </Bubble>
  )
}

// ---------- Ubicación ----------
function MapThumb() {
  return (
    <span className="map">
      <svg viewBox="0 0 290 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="290" height="150" className="m-bg" />
        <path d="M-10 118c40-10 70 4 104-6s52-30 86-22 60 30 120 18v50H-10z" className="m-water" />
        <rect x="170" y="14" width="74" height="46" rx="10" className="m-park" />
        <rect x="22" y="22" width="48" height="34" rx="8" className="m-park" />
        <g className="m-road" fill="none">
          <path d="M0 74h290M96 0v150M212 0v150M0 30l290 70M150 0l-60 150" strokeWidth="5" />
          <path d="M0 100h290M40 0v150M260 0v150M150 74l140-60" strokeWidth="3" />
        </g>
        <path d="M-10 54C60 64 120 40 160 62s90 20 140 6" fill="none" className="m-major" strokeWidth="7" />
      </svg>
      <span className="map-pin">
        <IcPin size={34} />
      </span>
    </span>
  )
}

function LocationBubble({ m, mine, first }: { m: Msg; mine: boolean; first: boolean }) {
  const loc = m.loc!
  return (
    <Bubble m={m} mine={mine} first={first} className="loc">
      <a className="map-link" href={loc.url} target="_blank" rel="noopener noreferrer">
        <MapThumb />
        {!loc.name && <Meta m={m} mine={mine} overlay />}
      </a>
      {loc.name && (
        <a className="loc-text" href={loc.url} target="_blank" rel="noopener noreferrer">
          <span className="loc-name">{loc.name}</span>
          {loc.address && loc.address !== loc.name && <span className="loc-addr">{loc.address}</span>}
          <Spacer m={m} mine={mine} />
        </a>
      )}
      {loc.name && <Meta m={m} mine={mine} />}
    </Bubble>
  )
}

function LiveLocationBubble({ m, mine, first }: { m: Msg; mine: boolean; first: boolean }) {
  return (
    <Bubble m={m} mine={mine} first={first} className="loc live">
      <MapThumb />
      <div className="loc-text">
        <span className="loc-name">
          <IcLiveLoc size={16} /> {S().liveLocation}
        </span>
        <span className="loc-addr">{S().liveEnded}</span>
        <Spacer m={m} mine={mine} />
      </div>
      <Meta m={m} mine={mine} />
    </Bubble>
  )
}

// ---------- Encuesta ----------
function PollBubble({ m, mine, first }: { m: Msg; mine: boolean; first: boolean }) {
  const poll = m.poll!
  const total = poll.options.reduce((a, o) => a + o.votes, 0)
  return (
    <Bubble m={m} mine={mine} first={first} className="poll">
      <div className="poll-q">{poll.question}</div>
      <div className="poll-hint">{S().pollHint}</div>
      {poll.options.map((o, i) => (
        <div key={i} className="poll-opt">
          <span className="poll-radio" />
          <span className="poll-main">
            <span className="poll-row">
              <span className="poll-text">{o.text}</span>
              <span className="poll-votes">{o.votes}</span>
            </span>
            <span className="poll-bar">
              <span style={{ width: `${total ? (o.votes / total) * 100 : 0}%` }} />
            </span>
          </span>
        </div>
      ))}
      <div className="poll-meta">
        <Meta m={m} mine={mine} />
      </div>
      <div className="poll-foot">{S().viewVotes}</div>
    </Bubble>
  )
}

// ---------- Avisos dentro de burbuja ----------
function NoticeBubble({ m, mine, first, icon, text, className }: { m: Msg; mine: boolean; first: boolean; icon: ReactNode; text: string; className: string }) {
  return (
    <Bubble m={m} mine={mine} first={first} className={cls('notice', className)}>
      <div className="txt">
        <span className="notice-ic">{icon}</span>
        <span className="notice-text">{text}</span>
        <Spacer m={m} mine={mine} />
      </div>
      <Meta m={m} mine={mine} />
    </Bubble>
  )
}

function CallBubble({ m, mine, first }: { m: Msg; mine: boolean; first: boolean }) {
  const s = S()
  // Una llamada sin respuesta es «perdida» para quien la recibió.
  const unanswered = m.kind === 'missedCall' || isNoAnswer(m.text)
  const missed = unanswered && !mine
  const title = missed ? (m.video ? s.missedVideo : s.missedVoice) : m.video ? s.videoCall : s.voiceCall
  // El detalle viene del export, en su idioma: los resultados conocidos se traducen; la duración, no.
  const sub = missed
    ? s.callBack
    : m.kind === 'missedCall' || isNoAnswer(m.text)
      ? s.noAnswer
      : isCallError(m.text)
        ? s.callFailed
        : (m.text ?? '')
  const icon = unanswered ? (m.video ? <IcMissedVideo size={20} /> : <IcMissedCall size={20} />) : m.video ? <IcVideo size={20} /> : <IcCall size={20} />
  return (
    <Bubble m={m} mine={mine} first={first} className="call">
      <div className="call-row">
        <span className={cls('call-ic', missed && 'missed')}>{icon}</span>
        <span className="call-text">
          <span className="call-title">{title}</span>
          <span className="call-sub">{sub}</span>
        </span>
      </div>
      <Meta m={m} mine={mine} />
    </Bubble>
  )
}

function ViewOnceIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 2.2" />
      <text x="12" y="16" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">
        1
      </text>
    </svg>
  )
}

// ---------- Fila ----------
function MessageBody({ m, mine, first }: { m: Msg; mine: boolean; first: boolean }) {
  switch (m.kind) {
    case 'image':
    case 'video':
    case 'gif':
      return <MediaBubble m={m} mine={mine} first={first} />
    case 'sticker':
      return <Sticker m={m} mine={mine} />
    case 'voice':
    case 'audio':
      return (
        <Bubble m={m} mine={mine} first={first} className="voice-bubble">
          <VoiceNote m={m} mine={mine} meta={<Meta m={m} mine={mine} />} />
        </Bubble>
      )
    case 'document':
      return <DocumentBubble m={m} mine={mine} first={first} />
    case 'contact':
      return <ContactBubble m={m} mine={mine} first={first} />
    case 'location':
      return <LocationBubble m={m} mine={mine} first={first} />
    case 'liveLocation':
      return <LiveLocationBubble m={m} mine={mine} first={first} />
    case 'poll':
      return <PollBubble m={m} mine={mine} first={first} />
    case 'missedCall':
    case 'call':
      return <CallBubble m={m} mine={mine} first={first} />
    case 'deleted':
      return (
        <NoticeBubble
          m={m}
          mine={mine}
          first={first}
          className="deleted"
          icon={<IcBlock size={17} />}
          text={mine ? S().deletedMine : S().deletedTheirs}
        />
      )
    case 'viewOnce':
      return <NoticeBubble m={m} mine={mine} first={first} className="viewonce" icon={<ViewOnceIcon />} text={S().opened} />
    case 'omitted':
      return (
        <>
          <NoticeBubbleWithCaption m={m} mine={mine} first={first} />
        </>
      )
    default: {
      const n = jumboCount(m.text)
      if (n)
        return (
          <Bubble m={m} mine={mine} first={first} className={`jumbo jumbo-${n}`}>
            <div className="txt">
              {m.text!.trim()}
              <Spacer m={m} mine={mine} />
            </div>
            <Meta m={m} mine={mine} />
          </Bubble>
        )
      return (
        <Bubble m={m} mine={mine} first={first} className="text">
          <TextBody m={m} mine={mine} text={m.text ?? ''} />
          <Meta m={m} mine={mine} />
        </Bubble>
      )
    }
  }
}

function NoticeBubbleWithCaption({ m, mine, first }: { m: Msg; mine: boolean; first: boolean }) {
  const om = S().omitted
  const label = (m.omitted && om[m.omitted]) || om.media
  return (
    <Bubble m={m} mine={mine} first={first} className="notice omitted">
      <div className="txt">
        <span className="notice-ic">
          <IcPhoto size={17} />
        </span>
        <span className="notice-text">{m.title ? `${m.title} · ${label.toLowerCase()}` : label}</span>
        {!m.text && <Spacer m={m} mine={mine} />}
      </div>
      {m.text && <TextBody m={m} mine={mine} text={m.text} />}
      <Meta m={m} mine={mine} />
    </Bubble>
  )
}

/** Aviso de cifrado sin el «Más información» final; si el export viene en otro idioma, el texto estándar. */
function encryptionText(text = ''): string {
  const own = resolveLang() === 'es' ? /cifrad/i : /encrypt/i
  if (!own.test(text)) return S().encryption
  return text.replace(/\s*\*?Más información\*?\s*$/i, '').replace(/\s*Learn more\.?$/i, '')
}

export const MessageRow = memo(function MessageRow({ item, flash }: { item: Item; flash: boolean }) {
  const ctx = useChatCtx()
  if (item.t === 'date') {
    return (
      <div className="row-center">
        <span className="chip">{dateChipLabel(item.ts, ctx.skin)}</span>
      </div>
    )
  }
  if (item.t === 'album') {
    return (
      <Row mine={item.mine} first={item.first} last={item.last} flash={flash}>
        <AlbumBubble ms={item.ms} mine={item.mine} first={item.first} />
      </Row>
    )
  }
  const m = item.m
  if (m.kind === 'system' || m.kind === 'encryption') {
    return (
      <div className="row-center">
        <span className={cls('sys', m.kind === 'encryption' && 'enc')}>
          {m.kind === 'encryption' && <IcLock size={11} />} {m.kind === 'encryption' ? encryptionText(m.text) : m.text}
          {m.kind === 'encryption' && <span className="enc-more"> {S().learnMore}</span>}
        </span>
      </div>
    )
  }
  return (
    <Row mine={item.mine} first={item.first} last={item.last} flash={flash}>
      <MessageBody m={m} mine={item.mine} first={item.first} />
    </Row>
  )
})
