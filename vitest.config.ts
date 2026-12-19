import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The modules' own tests only; local tools keep theirs elsewhere.
    include: ['*/src/**/*.test.ts'],
  },
});
