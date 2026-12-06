import { defineConfig } from 'vite';
// Built files go to ../GeoGod so GitHub Pages serves them at geogeniuses.win/GeoGod/
export default defineConfig({
  root: 'client',
  base: './',
  publicDir: 'public',
  build: { outDir: '../../GeoGod', emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  worker: { format: 'es' },
  test: { root: '.', include: ['tests/**/*.test.ts'], globals: true, testTimeout: 120000 },
} as any);
