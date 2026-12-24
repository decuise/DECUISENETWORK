import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  envDir: '../..',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'https://api.decuise.in',
        changeOrigin: true,
        headers: {
          Origin: 'https://decuise.in',
        },
      },
    },
  },
});
