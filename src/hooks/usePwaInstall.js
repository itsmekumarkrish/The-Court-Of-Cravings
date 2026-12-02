import { useState, useEffect, useCallback } from 'react';

function checkIsStandaloneOrNativeApp() {
  if (typeof window === 'undefined') return true;
  if (window.MyfoodcartAndroidPrinter) return true;
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  if (window.navigator?.standalone === true) return true;
  if (/;\s*wv\)/i.test(navigator.userAgent || '')) return true;
  return false;
}

function checkIsIosSafari() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return isIos;
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(() => checkIsStandaloneOrNativeApp());
  const isIos = checkIsIosSafari();

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice?.outcome === 'accepted') {
        setIsInstalled(true);
        return { outcome: 'accepted' };
      }
      return { outcome: 'dismissed' };
    }
    if (isIos) {
      return {
        outcome: 'ios-instructions',
        message: 'On iPhone/iPad: tap the Share button at the bottom of Safari, then choose "Add to Home Screen".'
      };
    }
    return {
      outcome: 'manual-instructions',
      message: 'Tap the browser menu (⋮) and choose "Install App" or "Add to Home screen".'
    };
  }, [deferredPrompt, isIos]);

  return {
    canShowInstall: !isInstalled && (Boolean(deferredPrompt) || isIos),
    hasNativePrompt: Boolean(deferredPrompt),
    isIos,
    isInstalled,
    triggerInstall
  };
}
