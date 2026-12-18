import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const worldRoot = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(worldRoot, '..');
export default defineConfig({
  root: worldRoot,
  publicDir: false,
  server: { host: '0.0.0.0', port: 8001, strictPort: false, fs: { allow: [repoRoot] } },
  optimizeDeps: { include: ['three'] },
  build: { outDir: resolve(repoRoot, 'dist-world-only'), emptyOutDir: true }
});