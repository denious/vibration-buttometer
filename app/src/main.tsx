import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './bars.css'
import App from './App.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'

const start = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )

// The font comes with the app, and is loaded before the first screen: drawn in the device's own font for a moment, a
// heading of one line becomes two and moves all below it. Where the font can't be loaded, the device's stands.
Promise.all([400, 500, 600].map((weight) => document.fonts.load(`${weight} 18px Inter`))).then(start, start)
