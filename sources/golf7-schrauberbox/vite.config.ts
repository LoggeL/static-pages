import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5317, strictPort: true },
  build: {
    outDir: '../../public/golf7-schrauberbox',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
});
