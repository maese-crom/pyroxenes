import { useEffect, type ReactNode } from 'react'
import { useChatData, useChats, type ChatData } from './core/chatStore'
import { l10n, useLang } from './core/i18n'
import { getPrefs, setPrefs, useDark, usePrefs, useSkin, type Skin } from './core/prefs'
import { back, chatPath, go, useRoute, type Route } from './core/router'
import { ChatList } from './ui/ChatList'
import { ChatView } from './ui/ChatView'
import { ContactInfo } from './ui/ContactInfo'
import { Gallery } from './ui/Gallery'
import { IcChannels, IcChat, IcGroups, IcSettings, IcStatus, IcLock } from './ui/icons'
import { ImportScreen } from './ui/ImportScreen'
import { Settings } from './ui/Settings'
import { SetupScreen } from './ui/SetupScreen'
import { Viewer } from './ui/Viewer'
import { Avatar } from './ui/Avatar'

let autoOpened = false

const S = l10n({
  es: {
    nav: 'Navegación',
    settings: 'Ajustes de la recreación',
    pick: 'Elige una conversación de la lista para verla.',
    local: 'Los mensajes se guardan sólo en este dispositivo.',
  },
  en: {
    nav: 'Navigation',
    settings: 'Recreation settings',
    pick: 'Choose a conversation from the list to view it.',
    local: 'Messages are stored only on this device.',
  },
})

function Splash() {
  return (
    <div className="splash">
      <div className="spinner" />
    </div>
  )
}

/** Pantalla/panel secundario según la ruta. */
function Secondary({ route, data, skin }: { route: Route; data: ChatData; skin: Skin }) {
  switch (route.view) {
    case 'info':
      return <ContactInfo data={data} skin={skin} />
    case 'media':
      return <Gallery data={data} skin={skin} tab={route.arg ?? 'multimedia'} />
    case 'settings':
      return <Settings data={data} skin={skin} />
    default:
      return null
  }
}

function WebShell({ route, data }: { route: Route; data: ChatData | null | undefined }) {
  const chats = useChats()
  const me = data?.chat.myAvatar
  const t = S()
  return (
    <div className="web-shell">
      <nav className="rail" aria-label={t.nav}>
        <div className="rail-top">
          <span className="rail-ic on" title="Chats">
            <IcChat size={22} />
          </span>
          <span className="rail-ic" aria-hidden="true">
            <IcStatus size={22} />
          </span>
          <span className="rail-ic" aria-hidden="true">
            <IcChannels size={22} />
          </span>
          <span className="rail-ic" aria-hidden="true">
            <IcGroups size={22} />
          </span>
        </div>
        <div className="rail-bottom">
          <button
            className="rail-ic"
            title={t.settings}
            onClick={() => {
              const id = route.chatId ?? chats?.[0]?.id
              if (id) go(chatPath(id, 'ajustes'))
            }}
          >
            <IcSettings size={22} />
          </button>
          <span className="rail-avatar">
            <Avatar blob={me} size={28} />
          </span>
        </div>
      </nav>
      <aside className="sidebar">
        <ChatList skin="web" activeId={route.chatId} />
      </aside>
      <main className="main">
        {data && (route.view === 'setup' || !data.chat.setupDone) ? (
          <SetupScreen data={data} />
        ) : data ? (
          <>
            <ChatView key={data.chat.id} data={data} skin="web" />
            <Secondary route={route} data={data} skin="web" />
          </>
        ) : data === undefined && route.chatId ? (
          <Splash />
        ) : (
          <div className="web-intro">
            <h2>Chats</h2>
            <p>{t.pick}</p>
            <p className="web-intro-foot">
              <IcLock size={12} /> {t.local}
            </p>
          </div>
        )}
      </main>
      {route.view === 'viewer' && data && <Viewer data={data} msgId={Number(route.arg)} web />}
    </div>
  )
}

function MobileShell({ route, data, skin }: { route: Route; data: ChatData | null | undefined; skin: Skin }) {
  if (!route.chatId) return <ChatList skin={skin} />
  if (!data) return <Splash />
  if (route.view === 'setup' || !data.chat.setupDone) return <SetupScreen data={data} />
  return (
    <>
      {/* La conversación sigue montada debajo para conservar la posición al volver. */}
      <ChatView key={data.chat.id} data={data} skin={skin} onBack={() => back('')} />
      <Secondary route={route} data={data} skin={skin} />
      {route.view === 'viewer' && <Viewer data={data} msgId={Number(route.arg)} web={false} />}
    </>
  )
}

export function App() {
  const skin = useSkin()
  const dark = useDark()
  const prefs = usePrefs()
  const lang = useLang()
  const route = useRoute()
  const chats = useChats()
  const data = useChatData(route.chatId)

  // Al abrir la app, ir directamente al último chat (o al único que haya).
  useEffect(() => {
    if (!chats || autoOpened) return
    autoOpened = true
    if (route.view !== 'list' || !chats.length) return
    const last = chats.find((c) => c.id === getPrefs().lastChat) ?? (chats.length === 1 ? chats[0] : null)
    if (last) go(chatPath(last.id, last.setupDone ? '' : 'configurar'), true)
  }, [chats, route.view])

  // En WhatsApp Web siempre hay un chat abierto si existe alguno.
  useEffect(() => {
    if (skin === 'web' && chats?.length && route.view === 'list' && autoOpened) {
      const last = chats.find((c) => c.id === getPrefs().lastChat) ?? chats[0]
      go(chatPath(last.id), true)
    }
  }, [skin, chats, route.view])

  useEffect(() => {
    if (route.chatId && route.chatId !== getPrefs().lastChat) setPrefs({ lastChat: route.chatId })
  }, [route.chatId])

  // Si el chat de la URL ya no existe, volver al inicio.
  useEffect(() => {
    if (route.chatId && data === null) go('', true)
  }, [route.chatId, data])

  useEffect(() => {
    const color = getComputedStyle(document.querySelector('.app') ?? document.body).getPropertyValue('--status-bar').trim()
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color || (dark ? '#161717' : '#ffffff'))
  }, [dark, skin])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  let content: ReactNode
  if (chats === undefined) content = <Splash />
  else if (route.view === 'import' || route.view === 'demo' || chats.length === 0)
    content = <ImportScreen key={route.view === 'demo' ? 'demo' : (route.arg ?? '')} />
  else if (skin === 'web') content = <WebShell route={route} data={data} />
  else content = <MobileShell route={route} data={data} skin={skin} />

  // `key={lang}`: al cambiar de idioma se vuelve a montar todo, también lo memorizado.
  return (
    <div key={lang} className={`app skin-${skin} ${dark ? 'theme-dark' : 'theme-light'} fs-${prefs.fontSize}`}>
      {content}
    </div>
  )
}
