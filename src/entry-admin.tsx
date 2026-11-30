import { createRoot } from 'react-dom/client'
import './styles.css'
import './styles-polish.css'
import { PrivateGate } from './components/PrivateGate'
import { AdminPage } from './views/AdminPage'
import { ToastHost } from './components/Toast'

createRoot(document.getElementById('root')!).render(
  <PrivateGate>
    <AdminPage />
    <ToastHost />
  </PrivateGate>,
)
