import { blobUrl } from './blobUrl'
import { DefaultAvatar } from './icons'

export function Avatar({ blob, size = 40, group = false, className }: { blob?: Blob; size?: number; group?: boolean; className?: string }) {
  const url = blobUrl(blob)
  return (
    <span className={`avatar ${className ?? ''}`} style={{ width: size, height: size }}>
      {url ? <img src={url} alt="" width={size} height={size} draggable={false} /> : <DefaultAvatar size={size} group={group} />}
    </span>
  )
}
