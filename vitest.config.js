import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/ui/**/*.test.js'],
    setupFiles: ['tests/ui/setup.js'],
  },
});
