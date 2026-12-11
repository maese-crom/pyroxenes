import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { ChatMeta, MediaBlob, MediaMeta, Msg } from './types'

interface Schema extends DBSchema {
  chats: { key: string; value: ChatMeta }
  messages: { key: string; value: { chatId: string; list: Msg[] } }
  media: { key: string; value: MediaMeta; indexes: { chatId: string } }
  blobs: { key: string; value: MediaBlob; indexes: { chatId: string } }
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null

export function db(): Promise<IDBPDatabase<Schema>> {
  dbp ??= openDB<Schema>('recreacion-whatsapp', 1, {
    upgrade(d) {
      d.createObjectStore('chats', { keyPath: 'id' })
      d.createObjectStore('messages', { keyPath: 'chatId' })
      d.createObjectStore('media', { keyPath: 'key' }).createIndex('chatId', 'chatId')
      d.createObjectStore('blobs', { keyPath: 'key' }).createIndex('chatId', 'chatId')
    },
  })
  return dbp
}

export const mediaKey = (chatId: string, name: string) => `${chatId}/${name}`

export async function listChats(): Promise<ChatMeta[]> {
  const all = await (await db()).getAll('chats')
  return all.sort((a, b) => b.lastTs - a.lastTs)
}

export async function getChat(id: string) {
  return (await db()).get('chats', id)
}

export async function putChat(chat: ChatMeta) {
  await (await db()).put('chats', chat)
}

export async function getMessages(chatId: string): Promise<Msg[]> {
  return (await (await db()).get('messages', chatId))?.list ?? []
}

export async function putMessages(chatId: string, list: Msg[]) {
  await (await db()).put('messages', { chatId, list })
}

export async function getMediaMetas(chatId: string): Promise<MediaMeta[]> {
  return (await db()).getAllFromIndex('media', 'chatId', chatId)
}

export async function putMedia(meta: MediaMeta, blob: MediaBlob) {
  const tx = (await db()).transaction(['media', 'blobs'], 'readwrite')
  await Promise.all([tx.objectStore('media').put(meta), tx.objectStore('blobs').put(blob), tx.done])
}

export async function updateMediaMeta(key: string, patch: Partial<MediaMeta>) {
  const d = await db()
  const cur = await d.get('media', key)
  if (cur) await d.put('media', { ...cur, ...patch })
}

export async function getBlob(key: string) {
  return (await db()).get('blobs', key)
}

export async function patchBlob(key: string, patch: Partial<MediaBlob>) {
  const d = await db()
  const cur = await d.get('blobs', key)
  if (cur) await d.put('blobs', { ...cur, ...patch })
}

export async function deleteChat(chatId: string) {
  const d = await db()
  const tx = d.transaction(['chats', 'messages', 'media', 'blobs'], 'readwrite')
  await tx.objectStore('chats').delete(chatId)
  await tx.objectStore('messages').delete(chatId)
  for (const store of ['media', 'blobs'] as const) {
    let cursor = await tx.objectStore(store).index('chatId').openCursor(chatId)
    while (cursor) {
      await cursor.delete()
      cursor = await cursor.continue()
    }
  }
  await tx.done
}
