import { useEffect, useSyncExternalStore } from 'react'
import { seedWave } from './audio'
import { deleteChat, getChat, getMediaMetas, getMessages, listChats, putChat } from './db'
import type { ChatMeta, MediaMeta, Msg } from './types'

export interface ChatData {
  chat: ChatMeta
  messages: Msg[]
  media: Map<string, MediaMeta>
}

// ---------- Lista de chats ----------
let chats: ChatMeta[] | undefined
const listListeners = new Set<() => void>()
let loadingList = false

export async function refreshChats() {
  loadingList = true
  try {
    chats = await listChats()
  } finally {
    loadingList = false
  }
  listListeners.forEach((l) => l())
}

export function useChats(): ChatMeta[] | undefined {
  const value = useSyncExternalStore(
    (fn) => {
      listListeners.add(fn)
      return () => listListeners.delete(fn)
    },
    () => chats,
  )
  useEffect(() => {
    if (!chats && !loadingList) void refreshChats()
  }, [])
  return value
}

// ---------- Un chat concreto ----------
const cache = new Map<string, ChatData | null>()
const listeners = new Map<string, Set<() => void>>()
const loading = new Set<string>()

const emit = (id: string) => listeners.get(id)?.forEach((l) => l())

async function loadChat(id: string) {
  if (loading.has(id)) return
  loading.add(id)
  try {
    const chat = await getChat(id)
    if (!chat) {
      cache.set(id, null)
    } else {
      const [messages, metas] = await Promise.all([getMessages(id), getMediaMetas(id)])
      const media = new Map(metas.map((m) => [m.name, m]))
      for (const m of metas) seedWave(m.key, m.wave)
      cache.set(id, { chat, messages, media })
    }
  } finally {
    loading.delete(id)
  }
  emit(id)
}

/** undefined = cargando, null = no existe. */
export function useChatData(id: string | null): ChatData | null | undefined {
  const value = useSyncExternalStore(
    (fn) => {
      if (!id) return () => {}
      if (!listeners.has(id)) listeners.set(id, new Set())
      listeners.get(id)!.add(fn)
      return () => listeners.get(id)?.delete(fn)
    },
    () => (id ? cache.get(id) : null),
  )
  useEffect(() => {
    if (id && !cache.has(id)) void loadChat(id)
  }, [id])
  return value
}

export async function updateChat(id: string, patch: Partial<ChatMeta>) {
  const cur = cache.get(id)?.chat ?? (await getChat(id))
  if (!cur) return
  const chat = { ...cur, ...patch }
  await putChat(chat)
  const data = cache.get(id)
  if (data) cache.set(id, { ...data, chat })
  emit(id)
  await refreshChats()
}

export async function removeChat(id: string) {
  await deleteChat(id)
  cache.delete(id)
  emit(id)
  await refreshChats()
}
