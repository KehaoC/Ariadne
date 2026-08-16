import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

// Default to dark theme, matching deepseek-harness web. Set data-theme on
// <html> so CSS tokens resolve before first paint.
document.documentElement.dataset.theme = 'dark'

createRoot(document.getElementById('root')!).render(<App />)
