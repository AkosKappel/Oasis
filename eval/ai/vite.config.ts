import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// Local page for `pnpm eval:ai`; not part of the extension build.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  resolve: {
    alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) },
  },
  server: { port: 5199, strictPort: true },
});
