import { createRoot } from 'react-dom/client'
import './styles.css'
import './styles-polish.css'
import { PrivateGate } from './components/PrivateGate'
import { HomePage } from './views/HomePage'

createRoot(document.getElementById('root')!).render(
  <PrivateGate>
    <HomePage />
  </PrivateGate>,
)
