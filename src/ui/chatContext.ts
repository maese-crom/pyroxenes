import { createContext, useContext } from 'react'
import type { Skin } from '../core/prefs'
import type { ChatMeta, MediaMeta } from '../core/types'

export interface ChatCtx {
  chatId: string
  chat: ChatMeta
  media: Map<string, MediaMeta>
  skin: Skin
  hl: RegExp | null
  openViewer: (msgId: number) => void
  /** Siguiente nota de voz consecutiva (para reproducirlas seguidas). */
  nextVoice: (msgId: number) => (() => { chatId: string; name: string } | null) | undefined
  authorColor: (author: string) => string
}

export const ChatContext = createContext<ChatCtx | null>(null)

export function useChatCtx(): ChatCtx {
  const c = useContext(ChatContext)
  if (!c) throw new Error('ChatContext no disponible')
  return c
}

const PALETTE = ['#e542a3', '#1f7aec', '#d95a00', '#008069', '#7f66ff', '#c4532d', '#02a698', '#9c27b0', '#fa6533', '#0a7cff']

export function colorFor(name: string): string {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0
  return PALETTE[Math.abs(h) % PALETTE.length]
}
