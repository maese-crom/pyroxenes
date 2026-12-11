import { afterEach, describe, expect, it, vi } from 'vitest'
import { dateChipLabel, listTimeLabel, timeLabel } from './dates'
import { driveErrorMessage } from './drive'
import { locale, resolveLang } from './i18n'
import { formatSize } from './kinds'

const browser = (...languages: string[]) => vi.stubGlobal('navigator', { language: languages[0], languages })

afterEach(() => vi.unstubAllGlobals())

describe('idioma', () => {
  it.each([
    [['es-ES'], 'es'],
    [['es-MX', 'en-US'], 'es'],
    [['ca-ES'], 'es'],
    [['en-GB'], 'en'],
    [['de-DE', 'en-US'], 'en'],
    [['fr-FR'], 'en'],
    [['de-DE', 'es-ES'], 'es'],
  ])('automático con %j → %s', (langs, want) => {
    browser(...langs)
    expect(resolveLang('auto')).toBe(want)
  })

  it('la elección en Ajustes manda sobre el navegador', () => {
    browser('es-ES')
    expect(resolveLang('en')).toBe('en')
    browser('en-US')
    expect(resolveLang('es')).toBe('es')
  })

  it('en inglés usa el país del navegador para fechas', () => {
    browser('fr-FR', 'en-GB')
    expect(locale('en')).toBe('en-GB')
    browser('fr-FR')
    expect(locale('en')).toBe('en-US')
    expect(locale('es')).toBe('es-ES')
  })
})

describe('textos en inglés', () => {
  const now = new Date(2026, 11, 11, 12).getTime()
  const at = (d: number, h = 21, m = 5) => new Date(2026, 11, d, h, m).getTime()

  it('fechas y horas', () => {
    browser('en-US')
    expect(timeLabel(at(11))).toMatch(/^9:05\sPM$/)
    expect(dateChipLabel(at(11), 'android', now)).toBe('Today')
    expect(dateChipLabel(at(10), 'android', now)).toBe('Yesterday')
    expect(dateChipLabel(new Date(2025, 2, 6).getTime(), 'android', now)).toBe('March 6, 2025')
    expect(dateChipLabel(new Date(2025, 2, 6).getTime(), 'web', now)).toBe('3/6/2025')
    expect(listTimeLabel(new Date(2025, 2, 6).getTime(), 'android', now)).toBe('3/6/25')
  })

  it('en español sigue igual', () => {
    browser('es-ES')
    expect(timeLabel(at(11))).toBe('21:05')
    expect(dateChipLabel(at(10), 'android', now)).toBe('Ayer')
    expect(dateChipLabel(new Date(2025, 2, 6).getTime(), 'web', now)).toBe('6/3/2025')
    expect(listTimeLabel(new Date(2025, 2, 6).getTime(), 'android', now)).toBe('6/3/25')
  })

  it('tamaños y errores', () => {
    browser('en-US')
    expect(formatSize(1.5 * 1024 * 1024)).toBe('1.5 MB')
    expect(driveErrorMessage(404, null)).toMatch(/Anyone with the link/)
    browser('es-ES')
    expect(formatSize(1.5 * 1024 * 1024)).toBe('1,5 MB')
  })
})
