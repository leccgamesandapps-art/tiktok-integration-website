import { createRoot } from 'react-dom/client'
import './styles.css'
import './styles-polish.css'
import './styles-dash.css'
import { SharePage } from './views/SharePage'
import { ToastHost } from './components/Toast'

createRoot(document.getElementById('root')!).render(
  <>
    <SharePage />
    <ToastHost />
  </>,
)
