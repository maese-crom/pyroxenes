import { useMemo, type PointerEvent, type ReactNode } from 'react'
import { cycleRate, placeholderWave, seek, toggle, usePlayer, useWave } from '../core/audio'
import { durationLabel } from '../core/dates'
import { mediaKey } from '../core/db'
import { l10n, resolveLang } from '../core/i18n'
import type { Msg } from '../core/types'
import { Avatar } from './Avatar'
import { useChatCtx } from './chatContext'
import { IcHeadset, IcMic, IcPause, IcPlay } from './icons'

const S = l10n({ es: { speed: 'Velocidad' }, en: { speed: 'Playback speed' } })

/** Nota de voz (o audio adjunto) con forma de onda, velocidad y avance. */
export function VoiceNote({ m, mine, meta }: { m: Msg; mine: boolean; meta: ReactNode }) {
  const ctx = useChatCtx()
  const file = m.file!
  const p = usePlayer()
  const key = mediaKey(ctx.chatId, file)
  const info = ctx.media.get(file)
  const real = useWave(ctx.chatId, file)
  const fallback = useMemo(() => placeholderWave(file), [file])
  const wave = real ?? info?.wave ?? fallback
  const isCurrent = p.key === key
  const dur = info?.duration || (isCurrent ? p.dur : 0)
  const frac = isCurrent && dur ? Math.min(1, p.pos / dur) : 0
  const playing = isCurrent && p.playing
  const isVoice = m.kind === 'voice'
  const next = ctx.nextVoice(m.id)

  const onSeek = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    seek(ctx.chatId, file, (e.clientX - r.left) / r.width, next)
  }

  const avatarBlob = mine ? ctx.chat.myAvatar : ctx.chat.isGroup ? undefined : ctx.chat.avatar

  const side = playing ? (
    <button className="v-rate" onClick={cycleRate} aria-label={S().speed}>
      {resolveLang() === 'es' ? String(p.rate).replace('.', ',') : p.rate}×
    </button>
  ) : isVoice ? (
    <span className="v-avatar">
      <Avatar blob={avatarBlob} size={ctx.skin === 'web' ? 55 : 48} />
      <span className="v-mic">
        <IcMic size={ctx.skin === 'web' ? 19 : 17} />
      </span>
    </span>
  ) : (
    <span className="v-audio-ic">
      <IcHeadset size={26} />
    </span>
  )

  return (
    <div className={`voice ${playing ? 'playing' : ''} ${isVoice ? '' : 'audio-file'}`}>
      <span className="v-side">{side}</span>
      <button className="v-play" onClick={() => toggle(ctx.chatId, file, next)} aria-label={playing ? 'Pausar' : 'Reproducir'}>
        {isCurrent && p.loading ? <span className="v-spin" /> : playing ? <IcPause size={30} /> : <IcPlay size={34} />}
      </button>
      <div className="v-body">
        <div className="v-wave" onPointerDown={onSeek} role="slider" aria-valuenow={Math.round(frac * 100)}>
          {wave.map((h, i) => (
            <span key={i} className={(i + 0.5) / wave.length <= frac ? 'on' : ''} style={{ height: `${Math.max(12, h)}%` }} />
          ))}
          <span className="v-dot" style={{ left: `${frac * 100}%` }} />
        </div>
        <div className="v-foot">
          <span className="v-time">{durationLabel(isCurrent && (p.playing || p.pos > 0) ? p.pos : dur)}</span>
          {meta}
        </div>
      </div>
    </div>
  )
}
