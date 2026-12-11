import { dayKey } from './dates'
import type { Msg } from './types'

export type Item =
  | { t: 'date'; key: string; ts: number }
  | { t: 'msg'; key: string; m: Msg; mine: boolean; first: boolean; last: boolean }
  | { t: 'album'; key: string; ms: Msg[]; mine: boolean; first: boolean; last: boolean }

const ALBUM_MIN = 4
const ALBUM_GAP = 2 * 60_000

const isAlbumable = (m: Msg) => (m.kind === 'image' || m.kind === 'video') && !m.text
const isBubbleless = (m: Msg) => m.kind === 'system' || m.kind === 'encryption'

/**
 * Convierte los mensajes en filas del chat: separadores de día, rachas de un
 * mismo autor (la primera burbuja lleva "colita") y álbumes de 4+ fotos seguidas.
 */
export function buildItems(messages: Msg[], me: string | null): Item[] {
  const visible = messages.filter((m) => m.kind !== 'empty')
  const items: Item[] = []
  let lastDay = -1
  for (let i = 0; i < visible.length; i++) {
    const m = visible[i]
    const day = dayKey(m.ts)
    if (day !== lastDay) {
      items.push({ t: 'date', key: `d${day}`, ts: m.ts })
      lastDay = day
    }
    const mine = m.author != null && m.author === me
    if (isAlbumable(m)) {
      let j = i
      while (
        j + 1 < visible.length &&
        isAlbumable(visible[j + 1]) &&
        visible[j + 1].author === m.author &&
        visible[j + 1].ts - visible[j].ts <= ALBUM_GAP &&
        dayKey(visible[j + 1].ts) === day
      ) {
        j++
      }
      if (j - i + 1 >= ALBUM_MIN) {
        items.push({ t: 'album', key: `a${m.id}`, ms: visible.slice(i, j + 1), mine, first: false, last: false })
        i = j
        continue
      }
    }
    items.push({ t: 'msg', key: `m${m.id}`, m, mine, first: false, last: false })
  }

  // Marcar inicio y fin de cada racha del mismo autor.
  const author = (it: Item) => (it.t === 'msg' ? (isBubbleless(it.m) ? undefined : it.m.author) : it.t === 'album' ? it.ms[0].author : undefined)
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (it.t === 'date') continue
    const a = author(it)
    it.first = a === undefined || author(items[i - 1] ?? { t: 'date', key: '', ts: 0 }) !== a
    it.last = a === undefined || i + 1 >= items.length || author(items[i + 1]) !== a
  }
  return items
}

/** Índice de la fila que contiene el mensaje `id`. */
export function itemIndexOf(items: Item[], id: number): number {
  return items.findIndex((it) => (it.t === 'msg' ? it.m.id === id : it.t === 'album' ? it.ms.some((m) => m.id === id) : false))
}
