import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['client/src/**/*.test.{ts,tsx}'],
    exclude: ['node_modules', 'dist', 'functions', 'firestore.rules.test.ts'],
  },
});
