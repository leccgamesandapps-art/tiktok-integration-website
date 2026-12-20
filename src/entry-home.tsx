import { createRoot } from 'react-dom/client'
import './styles.css'
import './styles-polish.css'
import './styles-cloud.css'
import './styles-official.css'
import { HomePage } from './views/HomePage'

createRoot(document.getElementById('root')!).render(<HomePage />)
