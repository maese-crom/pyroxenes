/** Órdenes para la conversación abierta (desde info, galería o visor). */
export type ChatAction = { type: 'search' } | { type: 'jump'; msgId: number }

const EVENT = 'chat-action'

export function emitChatAction(chatId: string, action: ChatAction) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { chatId, action } }))
}

export function onChatAction(chatId: string, fn: (a: ChatAction) => void): () => void {
  const h = (e: Event) => {
    const d = (e as CustomEvent<{ chatId: string; action: ChatAction }>).detail
    if (d.chatId === chatId) fn(d.action)
  }
  window.addEventListener(EVENT, h)
  return () => window.removeEventListener(EVENT, h)
}
