import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import capacitor from './capacitor.config.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The web view the app says it needs, so the two can't part.
  build: { target: `chrome${capacitor.android.minWebViewVersion}` },
})
