const DAY = 86_400_000

const pad = (n: number) => String(n).padStart(2, '0')

export const dayKey = (ts: number) => {
  const d = new Date(ts)
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
}

const startOfDay = (ts: number) => {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** "21:50" / "9:05", como WhatsApp en español. */
export function timeLabel(ts: number): string {
  const d = new Date(ts)
  return `${d.getHours()}:${pad(d.getMinutes())}`
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const longFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
const longNoYear = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' })
const weekday = new Intl.DateTimeFormat('es-ES', { weekday: 'long' })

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
  if (rel === 'hoy') return 'Hoy'
  if (rel === 'ayer') return 'Ayer'
  if (rel === 'semana') return cap(weekday.format(ts))
  const d = new Date(ts)
  const sameYear = d.getFullYear() === new Date(now).getFullYear()
  if (skin === 'web') return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`
  if (skin === 'ios') {
    const wd = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).format(ts)
    return sameYear ? cap(wd.replace(/\./g, '')) : longFmt.format(ts)
  }
  return sameYear ? longNoYear.format(ts) : longFmt.format(ts)
}

/** Hora/fecha de la lista de chats. */
export function listTimeLabel(ts: number, skin: 'android' | 'ios' | 'web', now = Date.now()): string {
  const rel = relativeDay(ts, now)
  if (rel === 'hoy') return timeLabel(ts)
  if (rel === 'ayer') return 'Ayer'
  if (rel === 'semana') return weekday.format(ts)
  const d = new Date(ts)
  const y = skin === 'web' ? d.getFullYear() : String(d.getFullYear()).slice(2)
  return `${d.getDate()}/${d.getMonth() + 1}/${y}`
}

export function fullDateTime(ts: number): string {
  return `${longFmt.format(ts)}, ${timeLabel(ts)}`
}

export function longDate(ts: number): string {
  return longFmt.format(ts)
}

export function monthLabel(ts: number): string {
  return cap(new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(ts))
}

export function durationLabel(secs: number | undefined): string {
  if (secs == null || !isFinite(secs)) return '0:00'
  const s = Math.max(0, Math.round(secs))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}
