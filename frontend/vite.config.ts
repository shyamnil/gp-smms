import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const target = env.VITE_BACKEND_PROXY || 'http://127.0.0.1:8000';
  const proxy = {
    '/api': { target, changeOrigin: true },
    '/uploads': { target, changeOrigin: true },
    '/demo': { target, changeOrigin: true },
    '/images': { target, changeOrigin: true },
  };

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
      allowedHosts: ['.freebuff.site', '.agent37.app', 'gp-smms.onrender.com'],
      proxy,
    },
    // Render runs the production bundle through Vite preview; keep same-origin
    // API and public-file requests routed to Laravel there as well.
    preview: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
      allowedHosts: ['.freebuff.site', '.agent37.app', 'gp-smms.onrender.com'],
      proxy,
    },
  };
});
