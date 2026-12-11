import { l10n, locale, resolveLang } from './i18n'

const DAY = 86_400_000

const pad = (n: number) => String(n).padStart(2, '0')

const S = l10n({
  es: { today: 'Hoy', yesterday: 'Ayer' },
  en: { today: 'Today', yesterday: 'Yesterday' },
})

export const dayKey = (ts: number) => {
  const d = new Date(ts)
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
}

const startOfDay = (ts: number) => {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

// Los formateadores de Intl son caros de crear: uno por locale y formato.
const fmtCache = new Map<string, Intl.DateTimeFormat>()
function fmt(opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const loc = locale()
  const key = `${loc}|${JSON.stringify(opts)}`
  let f = fmtCache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(loc, opts)
    fmtCache.set(key, f)
  }
  return f
}

/** "21:50" / "9:05" como WhatsApp en español; en inglés, según el país ("9:05 PM"). */
export function timeLabel(ts: number): string {
  if (resolveLang() === 'es') {
    const d = new Date(ts)
    return `${d.getHours()}:${pad(d.getMinutes())}`
  }
  return fmt({ hour: 'numeric', minute: '2-digit' }).format(ts)
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const longFmt = () => fmt({ day: 'numeric', month: 'long', year: 'numeric' })
const longNoYear = () => fmt({ day: 'numeric', month: 'long' })
const weekday = () => fmt({ weekday: 'long' })

/** Fecha corta numérica: 6/3/2021 en español; 3/6/2021, 06/03/2021… en inglés. */
function shortDate(ts: number, fullYear: boolean): string {
  if (resolveLang() === 'es') {
    const d = new Date(ts)
    const y = fullYear ? d.getFullYear() : String(d.getFullYear()).slice(2)
    return `${d.getDate()}/${d.getMonth() + 1}/${y}`
  }
  return fmt({ day: 'numeric', month: 'numeric', year: fullYear ? 'numeric' : '2-digit' }).format(ts)
}

function relativeDay(ts: number, now: number): 'hoy' | 'ayer' | 'semana' | null {
  const diff = Math.round((startOfDay(now) - startOfDay(ts)) / DAY)
  if (diff === 0) return 'hoy'
  if (diff === 1) return 'ayer'
  if (diff > 1 && diff < 7) return 'semana'
  return null
}

/** Texto de la píldora de fecha que separa los días. */
export function dateChipLabel(ts: number, skin: 'android' | 'ios' | 'web', now = Date.now()): string {
  const rel = relativeDay(ts, now)
  if (rel === 'hoy') return S().today
  if (rel === 'ayer') return S().yesterday
  if (rel === 'semana') return cap(weekday().format(ts))
  const sameYear = new Date(ts).getFullYear() === new Date(now).getFullYear()
  if (skin === 'web') return shortDate(ts, true)
  if (skin === 'ios') {
    const wd = fmt({ weekday: 'short', day: 'numeric', month: 'short' }).format(ts)
    return sameYear ? cap(wd.replace(/\./g, '')) : longFmt().format(ts)
  }
  return sameYear ? longNoYear().format(ts) : longFmt().format(ts)
}

/** Hora/fecha de la lista de chats. */
export function listTimeLabel(ts: number, skin: 'android' | 'ios' | 'web', now = Date.now()): string {
  const rel = relativeDay(ts, now)
  if (rel === 'hoy') return timeLabel(ts)
  if (rel === 'ayer') return S().yesterday
  if (rel === 'semana') return weekday().format(ts)
  return shortDate(ts, skin === 'web')
}

export function fullDateTime(ts: number): string {
  return `${longFmt().format(ts)}, ${timeLabel(ts)}`
}

export function longDate(ts: number): string {
  return longFmt().format(ts)
}

export function monthLabel(ts: number): string {
  return cap(fmt({ month: 'long', year: 'numeric' }).format(ts))
}

export function durationLabel(secs: number | undefined): string {
  if (secs == null || !isFinite(secs)) return '0:00'
  const s = Math.max(0, Math.round(secs))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}
