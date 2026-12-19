import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import capacitor from './capacitor.config.ts'

// The design tokens' one source: tokens.css in the newest design/package-v<N>/ (docs/design/system.md).
// The app's styles import it as `design-tokens.css`, so a new round's tokens reach the app with no copy.
const design = fileURLToPath(new URL('../design/', import.meta.url))
const parts = (name: string) => name.replace('package-v', '').split('.').map(Number)
const newest = readdirSync(design)
  .filter((name) => /^package-v\d+(\.\d+)*$/.test(name))
  .sort((a, b) => {
    const [x, y] = [parts(a), parts(b)]
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
    return 0
  })
  .pop()

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The web view the app says it needs, so the two can't part.
  build: { target: `chrome${capacitor.android.minWebViewVersion}` },
  resolve: { alias: { 'design-tokens.css': `${design}${newest}/tokens.css` } },
})
