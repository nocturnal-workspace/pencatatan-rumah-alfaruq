import { createApp } from 'vue';
import App from './App.vue';
import './style.css';

createApp(App).mount('#app');

if ('serviceWorker' in navigator) {
  const swUrl = `${import.meta.env.BASE_URL}sw.js`;

  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register(swUrl, {
        updateViaCache: 'none',
      });

      // Paksa update SW lama yang tidak menangkap Share Target
      reg.update().catch(() => undefined);

      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }

      reg.addEventListener('updatefound', () => {
        const neu = reg.installing;
        if (!neu) return;
        neu.addEventListener('statechange', () => {
          if (neu.state === 'installed' && navigator.serviceWorker.controller) {
            neu.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      });

      // Setelah SW baru aktif, reload sekali supaya Share Target memakai SW baru.
      // Jangan reload saat mode kilat — layar harus tetap untuk auto-close.
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        const q = new URLSearchParams(location.search);
        if (q.get('quick_close') === '1' || q.has('share-target')) return;
        try {
          const flag = sessionStorage.getItem('catat-quick-close');
          if (flag === 'ok' || flag === 'error') return;
        } catch {
          /* abaikan */
        }
        refreshing = true;
        location.reload();
      });
    } catch (err) {
      console.warn('Service worker gagal daftar:', err);
    }
  });
}
