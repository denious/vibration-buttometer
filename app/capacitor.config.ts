import type { CapacitorConfig } from '@capacitor/cli';

const config = {
  appId: 'com.ouspenski.buttometer',
  appName: 'Vibration Buttometer',
  webDir: 'dist',
  // The oldest web view the app draws on; the build aims at the same one (vite.config.ts). An older one gets the page
  // that says what to update (design blocker B48).
  android: { minWebViewVersion: 111 },
  server: { errorPath: 'too-old.html' },
  // What index.html says of the viewport, known before the page has loaded, so that its first frame doesn't move.
  plugins: { SystemBars: { initialViewportFitValueHint: 'cover' } },
} satisfies CapacitorConfig;

export default config;
