import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The modules' own tests and the scripts'; local tools keep theirs elsewhere.
    include: ['*/src/**/*.test.ts', 'scripts/*.test.mjs'],
  },
});
