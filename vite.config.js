import { execFileSync } from 'node:child_process';
import { defineConfig } from 'vite';

// Which version this is, for the error details a player can copy (src/faults.js)
const commit = () => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: import.meta.dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
process.env.VITE_BUILD ??= (process.env.GITHUB_SHA || commit()).slice(0, 7) || 'unknown';

// Relative paths, so the build works at github.io/<repository>/ or anywhere else.
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
