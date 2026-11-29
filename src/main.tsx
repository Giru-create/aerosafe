import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { AccessibilityProvider } from './contexts/AccessibilityContext'
import './index.css'
import App from './App'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('AeroSafe could not find its application root.')
}

createRoot(rootElement).render(
  <StrictMode>
    <AccessibilityProvider>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </AccessibilityProvider>
  </StrictMode>,
)
