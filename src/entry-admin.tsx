import { createRoot } from 'react-dom/client'
import './styles.css'
import './styles-polish.css'
import { AdminPage } from './views/AdminPage'
import { ToastHost } from './components/Toast'

createRoot(document.getElementById('root')!).render(
  <>
    <AdminPage />
    <ToastHost />
  </>,
)
