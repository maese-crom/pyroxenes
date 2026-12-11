import { useSyncExternalStore } from 'react'

export type Skin = 'android' | 'ios' | 'web'
export type MobileSkin = 'android' | 'ios'
export type Theme = 'system' | 'light' | 'dark'
export type FontSize = 'small' | 'medium' | 'large'
export type Layout = 'auto' | 'web' | 'mobile'
/** Idioma de la interfaz; `auto` = el del navegador. */
export type LangPref = 'auto' | 'es' | 'en'

export interface Prefs {
  mobileSkin: MobileSkin
  layout: Layout
  theme: Theme
  fontSize: FontSize
  lang: LangPref
  lastChat: string | null
}

const KEY = 'recreacion-prefs'
const DEFAULTS: Prefs = { mobileSkin: 'android', layout: 'auto', theme: 'system', fontSize: 'medium', lang: 'auto', lastChat: null }

let prefs: Prefs = (() => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return DEFAULTS
  }
})()

const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function setPrefs(patch: Partial<Prefs>) {
  prefs = { ...prefs, ...patch }
  localStorage.setItem(KEY, JSON.stringify(prefs))
  listeners.forEach((l) => l())
}

export const getPrefs = () => prefs

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, () => prefs)
}

// --- media queries ---
function mediaStore(query: string) {
  const mql = typeof window !== 'undefined' ? window.matchMedia(query) : null
  return {
    subscribe: (fn: () => void) => {
      mql?.addEventListener('change', fn)
      return () => mql?.removeEventListener('change', fn)
    },
    get: () => mql?.matches ?? false,
  }
}
const wide = mediaStore('(min-width: 900px)')
const dark = mediaStore('(prefers-color-scheme: dark)')

export function useIsWide() {
  return useSyncExternalStore(wide.subscribe, wide.get)
}

/** Estilo efectivo: WhatsApp Web en pantallas anchas, móvil en el resto. */
export function useSkin(): Skin {
  const p = usePrefs()
  const isWide = useIsWide()
  if (p.layout === 'web') return 'web'
  if (p.layout === 'mobile') return p.mobileSkin
  return isWide ? 'web' : p.mobileSkin
}

export function useDark(): boolean {
  const p = usePrefs()
  const sys = useSyncExternalStore(dark.subscribe, dark.get)
  return p.theme === 'system' ? sys : p.theme === 'dark'
}
