import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.tsx'
import { ToastProvider } from './components/ToastProvider.tsx'

// Apply the saved theme before the first paint, including on the sign-in pages.
document.documentElement.classList.toggle('dark', localStorage.getItem('theme') === 'dark')

// Page chunks from a previous deploy disappear when a new build goes live.
// Reload once to pick up the new build; repeated failures reach the error boundary.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('chunk_reload_at') || 0)
  if (Date.now() - last < 10_000) return
  sessionStorage.setItem('chunk_reload_at', String(Date.now()))
  event.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
)
