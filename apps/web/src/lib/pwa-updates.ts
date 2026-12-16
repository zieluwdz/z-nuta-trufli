import { registerSW } from 'virtual:pwa-register';
import { PWA_UPDATE_CHECK_MS, shouldCheckForUpdate } from './pwa-update-check';

export function setupPwaUpdates(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  let lastCheck = Date.now();

  registerSW({
    immediate: true,
    onRegisteredSW(_scriptUrl, registration) {
      if (!registration) return;

      const check = () => {
        const now = Date.now();
        if (!shouldCheckForUpdate(now, lastCheck)) return;
        lastCheck = now;
        void registration.update().catch(() => {
          // Offline or transient failure — the next check will retry.
        });
      };

      check();
      window.setInterval(check, PWA_UPDATE_CHECK_MS);
      window.addEventListener('focus', check);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
    onRegisterError(error) {
      console.warn('[pwa] service worker registration failed', error);
    },
  });
}
