import { BlobReader, BlobWriter, TextWriter, ZipReader, type Entry, type FileEntry } from '@zip.js/zip.js'
import { mediaKey, putChat, putMedia, putMessages } from './db'
import { l10n } from './i18n'
import { extOf, kindForFile, mimeFor, sniffExt } from './kinds'
import { imageInfo, opusDuration, pdfPages } from './mediaInfo'
import { guessGroupExporter, isHeaderLine, parseChat, resolveAttachment, titleFromFileName } from './parser'
import type { ChatMeta, MediaMeta, Msg } from './types'

export interface ImportProgress {
  phase: 'abriendo' | 'leyendo' | 'multimedia' | 'guardando'
  done: number
  total: number
}

const S = l10n({
  es: {
    noTxt: 'El archivo no contiene ningún .txt de chat. ¿Es un export de WhatsApp?',
    noMessages: 'No encuentro mensajes con el formato de WhatsApp en el .txt del archivo.',
    empty: 'El chat está vacío.',
  },
  en: {
    noTxt: "The file doesn't contain a chat .txt. Is it a WhatsApp export?",
    noMessages: "Can't find any messages in WhatsApp's format in the file's .txt.",
    empty: 'The chat is empty.',
  },
})

const isFile = (e: Entry): e is FileEntry => !e.directory

const baseName = (path: string) => path.split('/').pop() ?? path

/** Elige el .txt del chat: el que más líneas con formato de mensaje tiene. */
async function pickChatText(entries: FileEntry[]): Promise<{ entry: FileEntry; text: string }> {
  const txts = entries.filter((e) => /\.txt$/i.test(e.filename))
  if (!txts.length) throw new Error(S().noTxt)
  const preferred = txts.sort((a, b) => {
    const score = (e: FileEntry) => (/^_chat\.txt$|whatsapp/i.test(baseName(e.filename)) ? 1 : 0)
    return score(b) - score(a) || b.uncompressedSize - a.uncompressedSize
  })
  let best: { entry: FileEntry; text: string; score: number } | null = null
  for (const entry of preferred.slice(0, 6)) {
    const text = await entry.getData(new TextWriter('utf-8'))
    const lines = text.split('\n', 400)
    const score = lines.filter(isHeaderLine).length / Math.max(1, lines.length)
    if (!best || score > best.score) best = { entry, text, score }
    if (score > 0.5) break
  }
  if (!best || best.score === 0) throw new Error(S().noMessages)
  return best
}

export async function importExport(file: File, onProgress: (p: ImportProgress) => void): Promise<string> {
  onProgress({ phase: 'abriendo', done: 0, total: 1 })
  // Pedimos que el navegador no borre los datos para liberar espacio.
  navigator.storage?.persist?.().catch(() => {})

  const reader = new ZipReader(new BlobReader(file))
  try {
    const entries = (await reader.getEntries()).filter(isFile)
    onProgress({ phase: 'leyendo', done: 0, total: 1 })
    const { entry: chatEntry, text } = await pickChatText(entries)
    const parsed = parseChat(text)
    if (!parsed.messages.length) throw new Error(S().empty)

    const chatId = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    const referenced = new Set(parsed.messages.filter((m) => m.file).map((m) => m.file!))
    const mediaEntries = entries.filter((e) => e !== chatEntry && referenced.has(baseName(e.filename)))

    const realExt = new Map<string, string>()
    const durations = new Map<string, number | undefined>()
    let done = 0
    for (const entry of mediaEntries) {
      onProgress({ phase: 'multimedia', done, total: mediaEntries.length })
      const name = baseName(entry.filename)
      let ext = extOf(name)
      const raw = await entry.getData(new BlobWriter())
      if (!ext || ext === 'bin' || ext === 'dat') {
        ext = sniffExt(new Uint8Array(await raw.slice(0, 32).arrayBuffer())) || ext
      }
      realExt.set(name, ext)
      const mime = mimeFor(ext)
      const blob = raw.type === mime ? raw : new Blob([raw], { type: mime })
      const kind = kindForFile(name, ext)
      const meta: MediaMeta = { key: mediaKey(chatId, name), chatId, name, mime, ext, size: blob.size, kind }
      let thumb: Blob | undefined
      if (kind === 'image' || kind === 'sticker') {
        const info = await imageInfo(blob, kind === 'image')
        if (info) {
          meta.w = info.w
          meta.h = info.h
          thumb = info.thumb
          meta.hasThumb = !!thumb
        }
      } else if (kind === 'voice' || (kind === 'audio' && ext === 'opus')) {
        meta.duration = await opusDuration(blob)
        durations.set(name, meta.duration)
      } else if (ext === 'pdf') {
        meta.pages = await pdfPages(blob)
      }
      await putMedia(meta, { key: meta.key, chatId, blob, thumb })
      done++
    }
    onProgress({ phase: 'guardando', done, total: mediaEntries.length })

    let missing = 0
    let hidden = 0
    const messages: Msg[] = parsed.messages.map((m) => {
      if (m.kind === 'empty') hidden++
      if (m.kind === 'omitted') missing++
      // Adjuntos sin extensión (p. ej. "DOC-20250305-WA0074."): usamos la detectada.
      if (m.file && realExt.get(m.file) && !extOf(m.file)) {
        return resolveAttachment({ ...m, kind: 'attachment' }, realExt.get(m.file))
      }
      return m
    })
    // Adjuntos citados en el chat pero que no venían en el zip.
    const present = new Set(realExt.keys())
    for (const m of messages) {
      if (m.file && !present.has(m.file)) {
        m.kind = 'omitted'
        m.omitted = kindForFile(m.file, extOf(m.file))
        missing++
      }
    }

    const title = titleFromFileName(baseName(chatEntry.filename)) || titleFromFileName(file.name)
    const participants = parsed.participants
    // Un grupo en el que sólo escriben dos se reconoce por sus avisos.
    const isGroup = participants.length > 2 || parsed.groupHint
    // En un chat individual, quien exporta suele ser el participante que no da nombre al chat.
    const exporter = isGroup
      ? guessGroupExporter(messages, participants)
      : participants.length === 2
        ? (participants.find((p) => p !== title) ?? participants[0])
        : null
    const others = participants.filter((p) => p !== exporter)
    const visible = messages.filter((m) => m.kind !== 'empty')
    const lastMsg = visible[visible.length - 1]
    const chat: ChatMeta = {
      id: chatId,
      title: title || others[0] || 'Chat',
      sourceName: file.name,
      importedAt: Date.now(),
      format: parsed.format,
      participants,
      me: exporter,
      contactName: isGroup ? title : (others[0] ?? title),
      status: '',
      isGroup,
      count: visible.length,
      firstTs: visible[0]?.ts ?? Date.now(),
      lastTs: visible[visible.length - 1]?.ts ?? Date.now(),
      missingMedia: missing,
      hidden,
      setupDone: false,
      last: lastMsg && {
        author: lastMsg.author,
        kind: lastMsg.kind,
        text: lastMsg.text?.slice(0, 200),
        title: lastMsg.title,
        duration: lastMsg.file ? durations.get(lastMsg.file) : undefined,
        video: lastMsg.video,
      },
    }
    await putMessages(chatId, messages)
    await putChat(chat)
    return chatId
  } finally {
    await reader.close()
  }
}
