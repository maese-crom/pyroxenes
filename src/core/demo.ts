import { l10n, type Lang } from './i18n'
import type { ChatMeta } from './types'

/**
 * Chat de ejemplo para la demo (#/demo): un export inventado de principio a
 * fin, generado con scripts/demo/make_demo.py y servido desde public/demo/.
 */

const S = l10n({
  es: { status: 'en línea', failed: 'No se ha podido cargar el chat de ejemplo.' },
  en: { status: 'online', failed: "Couldn't load the example chat." },
})

/** Nombre con el que se guarda: así se reconoce si ya está cargado. */
export const demoSource = (lang: Lang) => `pyroxenes-demo-${lang}.zip`

async function get(path: string): Promise<Blob> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(S().failed)
  return res.blob()
}

export async function fetchDemo(lang: Lang): Promise<{ file: File; extra: Partial<ChatMeta> }> {
  const [zip, avatar, myAvatar] = await Promise.all([get(`/demo/${lang}.zip`), get('/demo/avatar.jpg'), get('/demo/me.jpg')])
  return {
    file: new File([zip], demoSource(lang), { type: 'application/zip' }),
    // Ya configurado: se abre directamente en la conversación.
    extra: { avatar, myAvatar, status: S().status, setupDone: true },
  }
}
