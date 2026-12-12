import { readFileSync } from 'node:fs'
import { TextWriter, Uint8ArrayReader, ZipReader } from '@zip.js/zip.js'
import { describe, expect, it } from 'vitest'
import { parseChat, resolveAttachment } from './parser'
import { parseHash } from './router'

// El chat de ejemplo (public/demo/) debe seguir leyéndose entero si cambia el parser.
describe.each(['es', 'en'])('chat de ejemplo (%s)', (lang) => {
  it('se lee entero, con todos sus tipos y sus adjuntos', async () => {
    const bytes = readFileSync(new URL(`../../public/demo/${lang}.zip`, import.meta.url))
    const zip = new ZipReader(new Uint8ArrayReader(new Uint8Array(bytes)))
    const entries = await zip.getEntries()
    const txt = entries.find((e) => e.filename.endsWith('.txt'))
    if (!txt || txt.directory) throw new Error('sin .txt')
    const chat = parseChat(await txt.getData(new TextWriter()))
    await zip.close()

    expect(chat.participants).toHaveLength(2)
    expect(chat.groupHint).toBe(false)
    expect(chat.dateOrder).toBe(lang === 'es' ? 'DMY' : 'MDY')
    const kinds = new Set(chat.messages.map((m) => resolveAttachment(m).kind))
    for (const k of ['encryption', 'text', 'image', 'voice', 'sticker', 'document', 'poll', 'location', 'missedCall', 'deleted']) {
      expect(kinds).toContain(k)
    }
    expect(chat.messages.some((m) => m.edited)).toBe(true)
    // Todo adjunto citado viene dentro del zip.
    const names = new Set(entries.map((e) => e.filename))
    for (const m of chat.messages) if (m.file) expect(names).toContain(m.file)
  })
})

it('#/demo es la ruta de la demo', () => {
  expect(parseHash('#/demo')).toEqual({ chatId: null, view: 'demo' })
})
