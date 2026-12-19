import type { CapacitorConfig } from '@capacitor/cli';

const config = {
  appId: 'com.ouspenski.buttometer',
  appName: 'Vibration Buttometer',
  webDir: 'dist',
  // The oldest web view the app draws on; the build aims at the same one (vite.config.ts). An older one gets the page
  // that says what to update (design blocker B48).
  android: { minWebViewVersion: 111 },
  server: { errorPath: 'too-old.html' },
} satisfies CapacitorConfig;

export default config;
