import { syncOrdersFromCloud } from '../services/orderService';
import { syncCompanyAndOutletsFromCloud } from '../services/outletService';
import { syncMenuFromCloud } from '../services/menuService';

/**
 * Cleanly remove temporary _sync query param after a Sync App reload
 */
export function cleanSyncQueryParam() {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_sync')) {
      url.searchParams.delete('_sync');
      window.history.replaceState({}, '', url.toString());
    }
  } catch {
    // Ignore URL errors
  }
}

/**
 * Sync cloud data, clear SW/browser caches, and reload the latest deployed app build
 */
export async function syncAppAndCloudData() {
  await Promise.race([
    Promise.allSettled([
      syncOrdersFromCloud(),
      syncCompanyAndOutletsFromCloud(),
      syncMenuFromCloud()
    ]),
    new Promise((resolve) => setTimeout(resolve, 10000))
  ]);

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.update().catch(() => {})));
    } catch {
      // Ignore SW update errors
    }
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cacheKeys = await window.caches.keys();
      await Promise.all(cacheKeys.map((key) => window.caches.delete(key)));
    } catch {
      // Ignore CacheStorage errors
    }
  }

  if (typeof window !== 'undefined' && window.MyfoodcartAndroidApp?.clearCacheAndReload) {
    window.MyfoodcartAndroidApp.clearCacheAndReload();
    return;
  }

  if (typeof window !== 'undefined') {
    try {
      await fetch(window.location.href, { cache: 'reload' });
    } catch {
      // Ignore pre-fetch error and force cache-busted navigation below
    }
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('_sync', String(Date.now()));
    window.location.replace(nextUrl.toString());
  }
}
