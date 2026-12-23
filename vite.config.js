import { defineConfig } from 'vite';

// Relative paths, so the build works at github.io/<repository>/ or anywhere else.
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
