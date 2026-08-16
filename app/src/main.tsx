import { createRoot } from 'react-dom/client'
import App from './App'
import 'leaflet/dist/leaflet.css'
import './styles.css'

// Default to light (white) theme. Set data-theme on <html> so CSS tokens
// resolve before first paint. The dark palette remains available as
// `data-theme="dark"` for a future theme toggle.
document.documentElement.dataset.theme = 'light'

createRoot(document.getElementById('root')!).render(<App />)
