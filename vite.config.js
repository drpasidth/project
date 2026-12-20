import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Use the machine's IP address (override with env API_HOST / WEB_HOST if it changes)
const IP = process.env.API_HOST || '192.168.1.21';
const API_PORT = process.env.API_PORT || '3001';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': `http://${IP}:${API_PORT}`,
    },
  },
});
