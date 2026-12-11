import { useEffect, useSyncExternalStore } from 'react'
import { getBlob, mediaKey, patchBlob } from './db'

/**
 * URLs de objeto para los adjuntos guardados en IndexedDB, con caché LRU para
 * no releer la base de datos cada vez que una burbuja entra en pantalla.
 */
export type Variant = 'thumb' | 'full' | 'poster'

const urls = new Map<string, string | null>() // null = no existe
const pending = new Set<string>()
const listeners = new Map<string, Set<() => void>>()
const MAX = 400

const id = (key: string, v: Variant) => `${v}|${key}`

function emit(k: string) {
  listeners.get(k)?.forEach((l) => l())
}

function remember(k: string, url: string | null) {
  urls.delete(k)
  urls.set(k, url)
  if (urls.size > MAX) {
    const oldest = urls.keys().next().value as string
    const u = urls.get(oldest)
    urls.delete(oldest)
    // Retrasamos la revocación por si alguna burbuja aún la está pintando.
    if (u) setTimeout(() => URL.revokeObjectURL(u), 30_000)
  }
  emit(k)
}

async function load(key: string, v: Variant) {
  const k = id(key, v)
  if (pending.has(k) || urls.has(k)) return
  pending.add(k)
  try {
    const rec = await getBlob(key)
    const blob = v === 'thumb' ? (rec?.thumb ?? rec?.blob) : v === 'poster' ? rec?.poster : rec?.blob
    remember(k, blob ? URL.createObjectURL(blob) : null)
  } finally {
    pending.delete(k)
  }
}

export function useMediaUrl(chatId: string, name: string | undefined, variant: Variant = 'full'): string | null | undefined {
  const key = name ? mediaKey(chatId, name) : ''
  const k = id(key, variant)
  const url = useSyncExternalStore(
    (fn) => {
      if (!listeners.has(k)) listeners.set(k, new Set())
      listeners.get(k)!.add(fn)
      return () => listeners.get(k)?.delete(fn)
    },
    () => (key ? urls.get(k) : null),
  )
  useEffect(() => {
    if (key) void load(key, variant)
  }, [key, variant])
  return url
}

export async function getMediaBlob(chatId: string, name: string): Promise<Blob | undefined> {
  return (await getBlob(mediaKey(chatId, name)))?.blob
}

/** Guarda un fotograma de un vídeo como miniatura (se genera la primera vez). */
export async function savePoster(chatId: string, name: string, poster: Blob) {
  const key = mediaKey(chatId, name)
  await patchBlob(key, { poster })
  remember(id(key, 'poster'), URL.createObjectURL(poster))
}
