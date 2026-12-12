import { useSyncExternalStore } from 'react'

/**
 * Rutas (hash) para que el botón/gesto "atrás" del móvil funcione:
 *   #/                      lista de chats
 *   #/c/<id>                conversación
 *   #/c/<id>/info           info del contacto
 *   #/c/<id>/media/<tab>    multimedia, enlaces y docs
 *   #/c/<id>/ajustes        ajustes de la recreación
 *   #/c/<id>/ver/<msgId>    visor de foto/vídeo
 *   #/importar              importar un export
 *   #/importar?drive=<id>   importar desde un enlace de Google Drive
 *   #/demo                  cargar y abrir el chat de ejemplo
 */
export interface Route {
  chatId: string | null
  view: 'list' | 'chat' | 'info' | 'media' | 'settings' | 'viewer' | 'import' | 'setup' | 'demo'
  /** Pestaña, id de mensaje o, en `import`, la consulta tras `?`. */
  arg?: string
}

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '')
  const qi = raw.indexOf('?')
  const query = qi >= 0 ? raw.slice(qi + 1) : ''
  const parts = (qi >= 0 ? raw.slice(0, qi) : raw).split('/').filter(Boolean).map(decodeURIComponent)
  if (parts[0] === 'demo') return { chatId: null, view: 'demo' }
  if (parts[0] === 'importar') return query ? { chatId: null, view: 'import', arg: query } : { chatId: null, view: 'import' }
  if (parts[0] !== 'c' || !parts[1]) return { chatId: null, view: 'list' }
  const chatId = parts[1]
  switch (parts[2]) {
    case 'info':
      return { chatId, view: 'info' }
    case 'media':
      return { chatId, view: 'media', arg: parts[3] ?? 'multimedia' }
    case 'ajustes':
      return { chatId, view: 'settings' }
    case 'configurar':
      return { chatId, view: 'setup' }
    case 'ver':
      return { chatId, view: 'viewer', arg: parts[3] }
    default:
      return { chatId, view: 'chat' }
  }
}

const subscribe = (fn: () => void) => {
  window.addEventListener('hashchange', fn)
  return () => window.removeEventListener('hashchange', fn)
}

let cachedHash = ''
let cachedRoute: Route = parseHash('')
const getRoute = () => {
  if (location.hash !== cachedHash) {
    cachedHash = location.hash
    cachedRoute = parseHash(cachedHash)
  }
  return cachedRoute
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getRoute)
}

/** Profundidad dentro de la app, guardada en cada entrada del historial. */
const depth = (): number => (history.state && typeof history.state.depth === 'number' ? history.state.depth : 0)

export function go(path: string, replace = false) {
  const hash = `#/${path.replace(/^\//, '')}`
  if (hash === location.hash) return
  if (replace) history.replaceState({ depth: depth() }, '', hash)
  else history.pushState({ depth: depth() + 1 }, '', hash)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** Vuelve atrás si hay historial dentro de la app; si no, va a `fallback`. */
export function back(fallback: string) {
  if (depth() > 0) history.back()
  else go(fallback, true)
}

export const chatPath = (id: string, sub = '') => `c/${encodeURIComponent(id)}${sub ? `/${sub}` : ''}`
