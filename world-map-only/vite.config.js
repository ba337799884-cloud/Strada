import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const repositoryRoot = resolve(projectRoot, '..');

export default defineConfig({
  root: projectRoot,
  publicDir: resolve(projectRoot, 'public'),
  resolve: { dedupe: ['three'] },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: false,
    fs: { allow: [repositoryRoot] }
  },
  optimizeDeps: { include: ['three'] },
  build: {
    outDir: resolve(projectRoot, 'dist'),
    emptyOutDir: true
  }
});
