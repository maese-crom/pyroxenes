import { useRef } from 'react'
import { l10n } from '../core/i18n'

const S = l10n({
  es: { pick: 'Elegir foto', change: 'Cambiar', remove: 'Quitar' },
  en: { pick: 'Choose photo', change: 'Change', remove: 'Remove' },
})

/** Formatos que cualquier navegador muestra: si la imagen ya cabe, se guarda tal cual. */
const KEEP = /^image\/(jpeg|png|webp|gif)$/

/**
 * Elegir/quitar una imagen. Se reduce a `maxSize` px por el lado mayor para no guardar
 * fotos enormes: 640 basta para fotos de perfil; el fondo necesita más.
 */
export function PhotoPicker({
  value,
  onChange,
  label = S().pick,
  maxSize = 640,
  quality = 0.88,
}: {
  value?: Blob
  onChange: (b: Blob | undefined) => void
  label?: string
  maxSize?: number
  quality?: number
}) {
  const input = useRef<HTMLInputElement>(null)
  const onFile = async (f: File) => {
    try {
      const bmp = await createImageBitmap(f)
      const scale = Math.min(1, maxSize / Math.max(bmp.width, bmp.height))
      if (scale === 1 && KEEP.test(f.type)) {
        bmp.close()
        onChange(f)
        return
      }
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) })
      const ctx = c.getContext('2d')
      if (ctx) {
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(bmp, 0, 0, c.width, c.height)
      }
      bmp.close()
      const b = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', quality))
      onChange(b ?? f)
    } catch {
      onChange(f)
    }
  }
  return (
    <span className="photo-picker">
      <button className="btn-secondary" onClick={() => input.current?.click()}>
        {value ? S().change : label}
      </button>
      {value && (
        <button className="btn-link" onClick={() => onChange(undefined)}>
          {S().remove}
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void onFile(f)
        }}
      />
    </span>
  )
}
