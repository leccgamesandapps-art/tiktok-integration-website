import { createRoot } from 'react-dom/client'
import './styles.css'
import './styles-polish.css'
import './styles-dash.css'
import { DiscordPage } from './views/DiscordPage'
import { ToastHost } from './components/Toast'

createRoot(document.getElementById('root')!).render(
  <>
    <DiscordPage />
    <ToastHost />
  </>,
)
