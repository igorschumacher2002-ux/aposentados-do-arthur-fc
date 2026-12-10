import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: { cssCodeSplit: false, assetsInlineLimit: 100000 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as any);
