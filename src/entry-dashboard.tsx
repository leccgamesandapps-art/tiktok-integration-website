import { createRoot } from 'react-dom/client'
import { DashboardPage } from './views/DashboardPage'
import './styles.css'
import './styles-dash.css'
import './styles-polish.css'
import './styles-cloud.css'
import './styles-official.css'

createRoot(document.getElementById('root')!).render(<DashboardPage />)
