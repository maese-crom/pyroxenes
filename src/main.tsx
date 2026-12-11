import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/roboto/400.css'
import '@fontsource/roboto/500.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/chat.css'
import './styles/screens.css'
import './styles/web.css'
import './styles/ios.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
