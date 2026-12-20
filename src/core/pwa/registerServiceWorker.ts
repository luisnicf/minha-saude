import { Capacitor } from '@capacitor/core';

export function registerOfflineServiceWorker(): void {
  if (typeof window === 'undefined') return;
  if (!import.meta.env.PROD) return;
  if (Capacitor.isNativePlatform()) return;
  if (!('serviceWorker' in navigator)) return;

  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const swUrl = `${normalizedBase}sw.js`;

  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register(swUrl, { scope: normalizedBase })
      .catch((error) => {
        console.warn('Não foi possível registrar o Service Worker offline:', error);
      });
  });
}
