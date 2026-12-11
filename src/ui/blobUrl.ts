/** URL estable por Blob (para avatares y fondos; son pocos y no se revocan). */
const urls = new WeakMap<Blob, string>()

export function blobUrl(blob: Blob | undefined | null): string | undefined {
  if (!blob) return undefined
  let u = urls.get(blob)
  if (!u) {
    u = URL.createObjectURL(blob)
    urls.set(blob, u)
  }
  return u
}
