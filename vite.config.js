import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const gasTarget = env.VITE_GAS_API_URL || '';
  let gasPath = '';
  try {
    gasPath = gasTarget ? new URL(gasTarget).pathname : '';
  } catch {
    gasPath = '';
  }

  return {
    plugins: [vue()],
    base: '/pencatatan-rumah-alfaruq/',
    server: {
      host: '0.0.0.0',
      port: 5173,
      // Browser → /gas-api → script.google.com (hindari CORS di Docker/lokal)
      proxy: gasPath
        ? {
            '/gas-api': {
              target: 'https://script.google.com',
              changeOrigin: true,
              secure: true,
              rewrite: (path) => {
                const q = path.includes('?') ? path.slice(path.indexOf('?')) : '';
                return gasPath + q;
              },
            },
          }
        : undefined,
    },
  };
});
