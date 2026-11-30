import { createRoot } from 'react-dom/client'
import './styles.css'
import './styles-polish.css'
import { PrivateGate } from './components/PrivateGate'
import { StartPage } from './views/StartPage'
import { ToastHost } from './components/Toast'

createRoot(document.getElementById('root')!).render(
  <PrivateGate>
    <StartPage />
    <ToastHost />
  </PrivateGate>,
)
