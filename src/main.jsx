import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { cleanSyncQueryParam } from './utils/appSync'

cleanSyncQueryParam()

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && !window.MyfoodcartWindowsPrinter) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore SW registration failures in unsupported environments
    })
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
