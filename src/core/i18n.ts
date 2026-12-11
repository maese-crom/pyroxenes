import { getPrefs, usePrefs, type LangPref } from './prefs'

/**
 * Idiomas de la interfaz. Cada archivo declara sus textos junto a donde se usan con
 * `l10n({ es: {...}, en: {...} })`; TypeScript obliga a que las dos versiones tengan
 * las mismas claves. Al cambiar de idioma, App vuelve a montar la interfaz entera.
 */
export type Lang = 'es' | 'en'

const navLangs = (): readonly string[] =>
  typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language]

/** Idioma efectivo: el elegido en Ajustes o, en automático, el del navegador. */
export function resolveLang(pref: LangPref = getPrefs().lang): Lang {
  if (pref === 'es' || pref === 'en') return pref
  for (const l of navLangs()) {
    // Catalán, euskera y gallego: mejor español que inglés.
    if (/^(es|ca|eu|gl)\b/i.test(l)) return 'es'
    if (/^en\b/i.test(l)) return 'en'
  }
  return 'en'
}

export function useLang(): Lang {
  return resolveLang(usePrefs().lang)
}

/** Locale para fechas y números: en inglés, el del navegador (EE. UU., Reino Unido…). */
export function locale(lang: Lang = resolveLang()): string {
  if (lang === 'es') return 'es-ES'
  return navLangs().find((l) => /^en\b/i.test(l)) ?? 'en-US'
}

/** Textos de un archivo en los dos idiomas. Devuelve una función que da los del idioma actual. */
export function l10n<T extends object>(d: { es: T; en: NoInfer<T> }): () => T {
  return () => d[resolveLang()]
}

/** Número con separadores del idioma actual (6.221 / 6,221). */
export const num = (n: number) => n.toLocaleString(locale())
