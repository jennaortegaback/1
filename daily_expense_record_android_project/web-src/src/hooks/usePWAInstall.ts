import {useEffect, useState} from 'react';
import {isOfflineStandaloneRuntime} from '../utils/storage';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [swReady, setSwReady] = useState(false);
  const [isPwaSupported, setIsPwaSupported] = useState(false);

  useEffect(() => {
    const offlineStandalone = isOfflineStandaloneRuntime();
    const checkStandalone = () => {
      const standalone =
        offlineStandalone ||
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        (window.navigator as unknown as {standalone?: boolean}).standalone === true;
      setIsInstalled(standalone);
    };

    checkStandalone();

    const ua = window.navigator.userAgent || '';
    const isIOSDevice =
      (/iPad|iPhone|iPod/.test(ua) ||
        (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)) &&
      !(window as unknown as {MSStream?: unknown}).MSStream;
    setIsIOS(isIOSDevice);
    setIsAndroid(/Android/i.test(ua));

    const isHttpOrigin =
      !offlineStandalone &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1');
    const hasManifestLink = Boolean(document.querySelector('link[rel="manifest"]'));
    const supportsSW = 'serviceWorker' in navigator;
    const pwaCapable = isHttpOrigin && hasManifestLink && supportsSW;
    setIsPwaSupported(pwaCapable);

    let cancelled = false;
    if (pwaCapable) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (cancelled) return;
          if (reg && (reg.active || reg.waiting || reg.installing)) {
            setSwReady(true);
            return;
          }
          // Wait briefly if registration is in progress
          navigator.serviceWorker.ready
            .then((readyReg) => {
              if (!cancelled && readyReg && readyReg.active) {
                setSwReady(true);
              }
            })
            .catch(() => {
              if (!cancelled) setSwReady(false);
            });
        })
        .catch(() => {
          if (!cancelled) setSwReady(false);
        });
    } else {
      setSwReady(false);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const mq = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
    if (mq && typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', checkStandalone);
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (mq && typeof mq.removeEventListener === 'function') {
        mq.removeEventListener('change', checkStandalone);
      }
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const {outcome} = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    swReady,
    isPwaSupported,
    install,
  };
}
