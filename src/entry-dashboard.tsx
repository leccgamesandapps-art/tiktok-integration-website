import { createRoot } from 'react-dom/client'
import './styles.css'
import './styles-polish.css'
import { PrivateGate } from './components/PrivateGate'
import { DashboardPage } from './views/DashboardPage'
import { ToastHost } from './components/Toast'

createRoot(document.getElementById('root')!).render(
  <PrivateGate>
    <DashboardPage />
    <ToastHost />
  </PrivateGate>,
)
