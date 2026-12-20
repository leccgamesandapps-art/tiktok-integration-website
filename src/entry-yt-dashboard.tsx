import { createRoot } from 'react-dom/client'
import { YtDashboardPage } from './views/YtDashboardPage'
import './styles.css'
import './styles-dash.css'
import './styles-polish.css'
import './styles-cloud.css'
import './styles-official.css'

createRoot(document.getElementById('root')!).render(<YtDashboardPage />)
