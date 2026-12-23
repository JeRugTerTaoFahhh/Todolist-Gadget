import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { refreshVisible } from './api'
import { restoreLook } from './look'
import './styles.css'

restoreLook()
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshVisible() })
addEventListener('online', refreshVisible)
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch((error: unknown) => console.warn('Offline start is unavailable:', error))

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
