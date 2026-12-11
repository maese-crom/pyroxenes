import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso'
import { onChatAction } from '../core/chatEvents'
import type { ChatData } from '../core/chatStore'
import { dateChipLabel, dayKey, timeLabel } from '../core/dates'
import { l10n, locale } from '../core/i18n'
import { buildItems, itemIndexOf, type Item } from '../core/items'
import { useDark, type Skin } from '../core/prefs'
import { chatPath, go } from '../core/router'
import { normalize, searchRegex } from '../core/textUtils'
import { Avatar } from './Avatar'
import { blobUrl } from './blobUrl'
import { MessageRow } from './Bubbles'
import { ChatContext, colorFor, type ChatCtx } from './chatContext'
import {
  IcAttach,
  IcBack,
  IcCalendar,
  IcCall,
  IcCamera,
  IcChevronLeft,
  IcClose,
  IcDoubleDown,
  IcDown,
  IcEmoji,
  IcMic,
  IcMore,
  IcPlus,
  IcSearch,
  IcUp,
  IcVideo,
} from './icons'
import { Menu, type MenuItem } from './Menu'
import { doodleUrl } from './wallpaper'

/** Como en WhatsApp: los demás por orden alfabético (los números al final) y «Tú» el último. */
function memberList(participants: string[], me: string | null, you: string): string {
  const coll = new Intl.Collator(locale())
  const isNum = (p: string) => Number(/^\+?\d/.test(p))
  const others = participants.filter((p) => p !== me).sort((a, b) => isNum(a) - isNum(b) || coll.compare(a, b))
  return [...others, ...(me ? [you] : [])].join(', ')
}

const S = l10n({
  es: {
    contactInfo: 'Info. del contacto',
    viewContact: 'Ver contacto',
    search: 'Buscar',
    goToDate: 'Ir a una fecha',
    goToFirst: 'Ir al primer mensaje',
    media: 'Multimedia, enlaces y docs',
    settings: 'Ajustes de la recreación',
    closeSearch: 'Cerrar búsqueda',
    searchPh: 'Buscar...',
    previous: 'Anterior',
    next: 'Siguiente',
    back: 'Atrás',
    iosSub: 'toca aquí para ver la info. del contacto',
    you: 'Tú',
    menu: 'Menú',
    toBottom: 'Ir al final',
    typeMessage: 'Escribe un mensaje',
    message: 'Mensaje',
    close: 'Cerrar',
    searchMessages: 'Buscar mensajes',
    searchHint: 'Buscar mensajes con este contacto.',
    noResults: 'No se encontraron mensajes.',
  },
  en: {
    contactInfo: 'Contact info',
    viewContact: 'View contact',
    search: 'Search',
    goToDate: 'Go to date',
    goToFirst: 'Go to first message',
    media: 'Media, links, and docs',
    settings: 'Recreation settings',
    closeSearch: 'Close search',
    searchPh: 'Search...',
    previous: 'Previous',
    next: 'Next',
    back: 'Back',
    iosSub: 'tap here for contact info',
    you: 'You',
    menu: 'Menu',
    toBottom: 'Scroll to bottom',
    typeMessage: 'Type a message',
    message: 'Message',
    close: 'Close',
    searchMessages: 'Search messages',
    searchHint: 'Search for messages with this contact.',
    noResults: 'No messages found.',
  },
})

const VList = Virtuoso<Item>

export function ChatView({ data, skin, onBack }: { data: ChatData; skin: Skin; onBack?: () => void }) {
  const { chat, messages, media } = data
  const dark = useDark()
  const items = useMemo(() => buildItems(messages, chat.me), [messages, chat.me])
  const vref = useRef<VirtuosoHandle>(null)
  const dateInput = useRef<HTMLInputElement>(null)

  const [flashId, setFlashId] = useState<number | null>(null)
  const [atBottom, setAtBottom] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [hit, setHit] = useState(-1)
  const [floating, setFloating] = useState<{ ts: number; show: boolean }>({ ts: 0, show: false })
  const hideTimer = useRef<number>(0)
  // Al abrir, mantener el final a la vista mientras se asientan las alturas.
  const stick = useRef(true)
  const scroller = useRef<HTMLElement | null>(null)
  const toBottom = useCallback(() => {
    const apply = () => {
      const el = scroller.current
      if (stick.current && el) el.scrollTop = el.scrollHeight
    }
    apply()
    requestAnimationFrame(apply)
  }, [])
  useEffect(() => {
    // Hasta que el usuario toque la lista, seguimos pegados al final.
    const ts = [80, 400, 1000, 2500].map((ms) => window.setTimeout(toBottom, ms))
    return () => ts.forEach(clearTimeout)
  }, [toBottom])
  const unstick = () => (stick.current = false)

  useEffect(() => {
    if (flashId == null) return
    const t = window.setTimeout(() => setFlashId(null), 1800)
    return () => clearTimeout(t)
  }, [flashId])

  const jumpTo = useCallback(
    (msgId: number) => {
      const i = itemIndexOf(items, msgId)
      if (i < 0) return
      stick.current = false
      vref.current?.scrollToIndex({ index: i, align: 'center', behavior: 'auto' })
      setFlashId(msgId)
    },
    [items],
  )

  useEffect(
    () =>
      onChatAction(chat.id, (a) => {
        if (a.type === 'search') setSearchOpen(true)
        else jumpTo(a.msgId)
      }),
    [chat.id, jumpTo],
  )

  // ---------- búsqueda ----------
  const hl = useMemo(() => (searchOpen ? searchRegex(query) : null), [searchOpen, query])
  const matches = useMemo(() => {
    const q = normalize(query.trim())
    if (!searchOpen || !q) return []
    return messages.filter((m) => m.text && normalize(m.text).includes(q)).map((m) => m.id)
  }, [messages, query, searchOpen])

  const goHit = (i: number) => {
    if (!matches.length) return
    const n = (i + matches.length) % matches.length
    setHit(n)
    jumpTo(matches[n])
  }

  const onQuery = (q: string) => {
    setQuery(q)
    setHit(-1)
  }

  const submitSearch = () => {
    // Como en WhatsApp: empieza por el resultado más reciente.
    if (hit < 0) goHit(matches.length - 1)
    else goHit(hit - 1)
  }

  const closeSearch = () => {
    setSearchOpen(false)
    setQuery('')
    setHit(-1)
  }

  const onDate = (value: string) => {
    if (!value) return
    const [y, mo, d] = value.split('-').map(Number)
    const start = new Date(y, mo - 1, d).getTime()
    const target = messages.find((m) => m.ts >= start && m.kind !== 'empty') ?? messages[messages.length - 1]
    if (target) jumpTo(target.id)
  }

  const openDatePicker = () => {
    const el = dateInput.current
    if (!el) return
    if (typeof el.showPicker === 'function') el.showPicker()
    else el.click()
  }

  // ---------- fecha flotante ----------
  // Fecha del primer mensaje realmente visible (no del primero renderizado).
  const rafDate = useRef(0)
  const onScroll = useCallback(() => {
    cancelAnimationFrame(rafDate.current)
    rafDate.current = requestAnimationFrame(() => {
      const el = scroller.current
      if (!el) return
      const top = el.getBoundingClientRect().top + 4
      for (const node of el.querySelectorAll<HTMLElement>('[data-index]')) {
        if (node.getBoundingClientRect().bottom > top) {
          const it = items[Number(node.dataset.index)]
          if (!it) return
          const ts = it.t === 'date' ? it.ts : it.t === 'msg' ? it.m.ts : it.ms[0].ts
          setFloating((f) => (dayKey(f.ts) === dayKey(ts) ? f : { ...f, ts }))
          return
        }
      }
    })
  }, [items])
  const onScrolling = useCallback((scrolling: boolean) => {
    clearTimeout(hideTimer.current)
    if (scrolling) setFloating((f) => (f.show ? f : { ...f, show: true }))
    else hideTimer.current = window.setTimeout(() => setFloating((f) => (f.show ? { ...f, show: false } : f)), 1200)
  }, [])

  // ---------- notas de voz seguidas ----------
  const nextVoice = useCallback(
    (msgId: number) => {
      const idx = messages.findIndex((m) => m.id === msgId)
      return () => {
        for (let i = idx + 1; i < messages.length; i++) {
          const n = messages[i]
          if (n.kind === 'empty') continue
          return n.kind === 'voice' && n.file ? { chatId: chat.id, name: n.file } : null
        }
        return null
      }
    },
    [messages, chat.id],
  )

  const openViewer = useCallback((msgId: number) => go(chatPath(chat.id, `ver/${msgId}`)), [chat.id])
  const ctx: ChatCtx = useMemo(
    () => ({ chatId: chat.id, chat, media, skin, hl, openViewer, nextVoice, authorColor: colorFor }),
    [chat, media, skin, hl, openViewer, nextVoice],
  )

  const menu: MenuItem[] = [
    { label: skin === 'web' ? S().contactInfo : S().viewContact, onClick: () => go(chatPath(chat.id, 'info')) },
    { label: S().search, onClick: () => setSearchOpen(true) },
    { label: S().goToDate, onClick: openDatePicker },
    { label: S().goToFirst, onClick: () => vref.current?.scrollToIndex({ index: 0, align: 'start' }) },
    { label: S().media, onClick: () => go(chatPath(chat.id, 'media/multimedia')) },
    { label: S().settings, onClick: () => go(chatPath(chat.id, 'ajustes')) },
  ]

  const wallpaper = blobUrl(chat.wallpaper)
  const bgStyle = wallpaper
    ? { backgroundImage: `url("${wallpaper}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { backgroundImage: doodleUrl(dark ? 'rgba(255,255,255,0.055)' : 'rgba(80,60,40,0.10)') }

  const name = chat.contactName || chat.title
  const sub = chat.status || (chat.isGroup ? memberList(chat.participants, chat.me, S().you) : '')

  return (
    <ChatContext.Provider value={ctx}>
      <section className="chat" style={bgStyle}>
        {searchOpen && skin !== 'web' ? (
          <header className="chat-head searching">
            <button className="ic" onClick={closeSearch} aria-label={S().closeSearch}>
              <IcBack />
            </button>
            <input
              className="search-input"
              autoFocus
              placeholder={S().searchPh}
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitSearch()}
              enterKeyHint="search"
            />
            {query && matches.length > 0 && (
              <span className="search-count">
                {hit >= 0 ? matches.length - hit : 0}/{matches.length}
              </span>
            )}
            <button className="ic" onClick={openDatePicker} aria-label={S().goToDate}>
              <IcCalendar size={22} />
            </button>
            <button className="ic" disabled={!matches.length} onClick={submitSearch} aria-label={S().previous}>
              <IcUp />
            </button>
            <button className="ic" disabled={!matches.length || hit < 0} onClick={() => goHit(hit + 1)} aria-label={S().next}>
              <IcDown />
            </button>
          </header>
        ) : (
          <header className="chat-head">
            {skin !== 'web' && (
              <button className="ic back" onClick={onBack} aria-label={S().back}>
                {skin === 'ios' ? <IcChevronLeft size={34} /> : <IcBack />}
              </button>
            )}
            <button className="head-main" onClick={() => go(chatPath(chat.id, 'info'))}>
              <Avatar blob={chat.avatar} size={40} group={chat.isGroup} />
              <span className="head-text">
                <span className="head-name">{name}</span>
                {(sub || skin === 'ios') && <span className="head-sub">{sub || S().iosSub}</span>}
              </span>
            </button>
            <div className="head-actions">
              {skin === 'web' ? (
                <>
                  <span className="ic video-pill" aria-hidden="true">
                    <IcVideo size={22} />
                    <IcDown size={18} />
                  </span>
                  <button className="ic" onClick={() => setSearchOpen(true)} aria-label={S().search}>
                    <IcSearch />
                  </button>
                </>
              ) : (
                <>
                  <span className="ic" aria-hidden="true">
                    <IcVideo />
                  </span>
                  <span className="ic" aria-hidden="true">
                    <IcCall size={22} />
                  </span>
                </>
              )}
              {skin !== 'ios' && (
                <button className="ic" onClick={() => setMenuOpen(true)} aria-label={S().menu}>
                  <IcMore />
                </button>
              )}
            </div>
            {menuOpen && <Menu items={menu} onClose={() => setMenuOpen(false)} />}
          </header>
        )}

        <input ref={dateInput} type="date" className="date-input" onChange={(e) => onDate(e.target.value)} tabIndex={-1} aria-hidden="true" />

        <div className="chat-body" onWheel={unstick} onTouchStart={unstick} onKeyDown={unstick} onPointerDown={unstick}>
          <VList
            ref={vref}
            className="chat-scroll"
            data={items}
            computeItemKey={(_, it) => it.key}
            initialTopMostItemIndex={INITIAL_INDEX}
            alignToBottom
            atBottomStateChange={setAtBottom}
            atBottomThreshold={120}
            onScroll={onScroll}
            isScrolling={onScrolling}
            totalListHeightChanged={toBottom}
            scrollerRef={(el) => (scroller.current = el as HTMLElement | null)}
            increaseViewportBy={{ top: 900, bottom: 600 }}
            components={LIST_COMPONENTS}
            itemContent={(_, it) => (
              <MessageRow item={it} flash={flashId != null && (it.t === 'msg' ? it.m.id === flashId : it.t === 'album' && it.ms.some((m) => m.id === flashId))} />
            )}
          />
          <div className={`float-date ${floating.show && floating.ts ? 'show' : ''}`}>
            <span className="chip">{floating.ts ? dateChipLabel(floating.ts, skin) : ''}</span>
          </div>
          {!atBottom && (
            <button
              className="fab-down"
              onClick={() => vref.current?.scrollToIndex({ index: items.length - 1, align: 'end', behavior: 'smooth' })}
              aria-label={S().toBottom}
            >
              <IcDoubleDown size={22} />
            </button>
          )}
        </div>

        <InputBar skin={skin} />
      </section>
      {searchOpen && skin === 'web' && (
        <WebSearchPanel
          query={query}
          onQuery={onQuery}
          matches={matches}
          messages={data.messages}
          me={chat.me}
          hl={hl}
          onPick={(id) => jumpTo(id)}
          onClose={closeSearch}
          onDate={openDatePicker}
        />
      )}
    </ChatContext.Provider>
  )
}

const INITIAL_INDEX = { index: 'LAST' as const, align: 'end' as const }

const LIST_COMPONENTS = {
  Header: () => <div style={{ height: 10 }} />,
  Footer: () => <div style={{ height: 8 }} />,
}

/** Barra de escribir: idéntica a la de WhatsApp pero sin función. */
function InputBar({ skin }: { skin: Skin }) {
  if (skin === 'ios') {
    return (
      <footer className="input-bar" aria-hidden="true">
        <span className="ic">
          <IcPlus size={28} />
        </span>
        <div className="input-pill">
          <span className="input-ph" />
          <span className="ic sticker-ic">
            <IcEmoji size={22} />
          </span>
        </div>
        <span className="ic">
          <IcCamera size={24} />
        </span>
        <span className="ic">
          <IcMic size={24} />
        </span>
      </footer>
    )
  }
  if (skin === 'web') {
    return (
      <footer className="input-bar" aria-hidden="true">
        <div className="input-pill">
          <span className="ic">
            <IcPlus />
          </span>
          <span className="ic">
            <IcEmoji />
          </span>
          <span className="input-ph">{S().typeMessage}</span>
          <span className="ic">
            <IcMic />
          </span>
        </div>
      </footer>
    )
  }
  return (
    <footer className="input-bar" aria-hidden="true">
      <div className="input-pill">
        <span className="ic">
          <IcEmoji />
        </span>
        <span className="input-ph">{S().message}</span>
        <span className="ic rot">
          <IcAttach />
        </span>
        <span className="ic">
          <IcCamera />
        </span>
      </div>
      <span className="mic-btn">
        <IcMic />
      </span>
    </footer>
  )
}

function WebSearchPanel(props: {
  query: string
  onQuery: (q: string) => void
  matches: number[]
  messages: ChatData['messages']
  me: string | null
  hl: RegExp | null
  onPick: (id: number) => void
  onClose: () => void
  onDate: () => void
}) {
  const byId = useMemo(() => new Map(props.messages.map((m) => [m.id, m])), [props.messages])
  const results = [...props.matches].reverse().slice(0, 300)
  return (
    <aside className="drawer search-drawer">
      <header className="drawer-head">
        <button className="ic" onClick={props.onClose} aria-label={S().close}>
          <IcClose />
        </button>
        <span>{S().searchMessages}</span>
      </header>
      <div className="drawer-search">
        <button className="ic" onClick={props.onDate} aria-label={S().goToDate}>
          <IcCalendar size={20} />
        </button>
        <input autoFocus placeholder={S().searchPh} value={props.query} onChange={(e) => props.onQuery(e.target.value)} />
      </div>
      <div className="drawer-body">
        {!props.query && <p className="drawer-hint">{S().searchHint}</p>}
        {props.query && !results.length && <p className="drawer-hint">{S().noResults}</p>}
        {results.map((id) => {
          const m = byId.get(id)!
          return (
            <button key={id} className="search-hit" onClick={() => props.onPick(id)}>
              <span className="hit-date">{new Date(m.ts).toLocaleDateString(locale())}</span>
              <span className="hit-text">
                {m.author === props.me && <span className="hit-tick">✓✓ </span>}
                <HitSnippet text={m.text ?? ''} query={props.query} />
              </span>
              <span className="hit-time">{timeLabel(m.ts)}</span>
            </button>
          )
        })}
      </div>
    </aside>
  )
}

function HitSnippet({ text, query }: { text: string; query: string }) {
  const n = normalize(text)
  const i = n.indexOf(normalize(query.trim()))
  const start = Math.max(0, i - 30)
  const snippet = (start > 0 ? '…' : '') + text.slice(start, start + 120).replace(/\n/g, ' ')
  const qi = normalize(snippet).indexOf(normalize(query.trim()))
  if (qi < 0) return <>{snippet}</>
  const len = query.trim().length
  return (
    <>
      {snippet.slice(0, qi)}
      <mark className="hl">{snippet.slice(qi, qi + len)}</mark>
      {snippet.slice(qi + len)}
    </>
  )
}
