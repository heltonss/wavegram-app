import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' permite carregar o build via file:// dentro do Electron
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  build: { outDir: 'dist' },
});
