import type { ReactNode } from 'react'

/**
 * Formato de WhatsApp: *negrita*, _cursiva_, ~tachado~, `código`, ```bloque```,
 * citas con "> ", listas con "- " o "1. ", y enlaces/emails/teléfonos.
 */

const LINK_RE = new RegExp(
  [
    String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}`, // email
    String.raw`(?:https?:\/\/|www\.)[^\s<]*[^\s<.,:;"'”’)\]!?¿¡]`, // url
    String.raw`\b[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|es|org|net|io|dev|app|ai|gov|edu|info|me|co|eu|uk|de|fr|it|pt|mx|ar|tv|ly|gl|be|link|xyz|cat|gal|eus)\b(?:\/[^\s<]*[^\s<.,:;"'”’)\]!?])?`, // dominio suelto
    String.raw`(?<![\w/])\+?\d[\d \-]{7,}\d(?![\w/])`, // teléfono
  ].join('|'),
  'gi',
)

function linkHref(t: string): string | null {
  if (/^[\w.+-]+@/.test(t)) return `mailto:${t}`
  if (/^https?:\/\//i.test(t)) return t
  if (/^[+\d]/.test(t)) {
    const digits = t.replace(/\D/g, '')
    return digits.length >= 9 && digits.length <= 15 ? `tel:${t.replace(/[ -]/g, '')}` : null
  }
  return `https://${t}`
}

let keySeq = 0
const k = () => `k${keySeq++}`

function highlight(text: string, hl: RegExp | null): ReactNode[] {
  if (!hl || !text) return [text]
  const out: ReactNode[] = []
  let last = 0
  hl.lastIndex = 0
  for (const m of text.matchAll(hl)) {
    if (!m[0]) continue
    if (m.index! > last) out.push(text.slice(last, m.index))
    out.push(
      <mark key={k()} className="hl">
        {m[0]}
      </mark>,
    )
    last = m.index! + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

function linkify(text: string, hl: RegExp | null): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(LINK_RE)) {
    const href = linkHref(m[0])
    if (!href) continue
    if (m.index! > last) out.push(...highlight(text.slice(last, m.index), hl))
    out.push(
      <a key={k()} href={href} target="_blank" rel="noopener noreferrer" className="lnk" onClick={(e) => e.stopPropagation()}>
        {highlight(m[0], hl)}
      </a>,
    )
    last = m.index! + m[0].length
  }
  if (last < text.length) out.push(...highlight(text.slice(last), hl))
  return out
}

const MARK_RE = /(^|[^\p{L}\p{N}])([*_~`])(?![\s*_~`])((?:(?!\2).)*?\S)\2(?=$|[^\p{L}\p{N}])/u
const TAG: Record<string, string> = { '*': 'strong', _: 'em', '~': 's', '`': 'code' }

function inline(text: string, hl: RegExp | null): ReactNode[] {
  const m = MARK_RE.exec(text)
  if (!m) return linkify(text, hl)
  const start = m.index + m[1].length
  const end = m.index + m[0].length
  const Tag = TAG[m[2]] as 'strong'
  const inner = m[2] === '`' ? highlight(m[3], hl) : inline(m[3], hl)
  return [
    ...linkify(text.slice(0, start), hl),
    <Tag key={k()} className={m[2] === '`' ? 'icode' : undefined}>
      {inner}
    </Tag>,
    ...inline(text.slice(end), hl),
  ]
}

function lines(text: string, hl: RegExp | null): ReactNode[] {
  const out: ReactNode[] = []
  const ls = text.split('\n')
  ls.forEach((line, i) => {
    let m: RegExpExecArray | null
    if ((m = /^>\s(.*)$/.exec(line))) {
      out.push(
        <span key={k()} className="quote-line">
          {inline(m[1], hl)}
        </span>,
      )
    } else if ((m = /^[-*•]\s(.*)$/.exec(line))) {
      out.push(
        <span key={k()} className="li">
          <span className="li-mark">•</span>
          <span>{inline(m[1], hl)}</span>
        </span>,
      )
    } else if ((m = /^(\d{1,3})\.\s(.*)$/.exec(line))) {
      out.push(
        <span key={k()} className="li">
          <span className="li-mark">{m[1]}.</span>
          <span>{inline(m[2], hl)}</span>
        </span>,
      )
    } else {
      out.push(...inline(line, hl))
      if (i < ls.length - 1) out.push('\n')
    }
  })
  return out
}

export function RichText({ text, hl }: { text: string; hl: RegExp | null }) {
  const parts = text.split(/```([\s\S]+?)```/)
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <code key={i} className="mono">
            {highlight(p, hl)}
          </code>
        ) : (
          <span key={i}>{lines(p, hl)}</span>
        ),
      )}
    </>
  )
}
