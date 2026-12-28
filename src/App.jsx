import React, { useState, useEffect, useRef } from 'react';
import CustomerMenu from './components/CustomerMenu';
import RestaurantDashboard from './components/RestaurantDashboard';
import QRGenerator from './components/QRGenerator';
import StaffAuthModal from './components/StaffAuthModal';
import SalesReport from './components/SalesReport';
import StatementPage from './components/StatementPage';
import MenuManager from './components/MenuManager';
import CafeOrderTaking from './components/CafeOrderTaking';
import DeliveryOrderTaking from './components/DeliveryOrderTaking';
import MasterDashboard from './components/MasterDashboard';
import MasterAuthModal from './components/MasterAuthModal';
import OutletProfile from './components/OutletProfile';
import {
  playNewOrderAlert, unlockAudio, playChime,
  VOICE_OPTIONS, getVoicePreference, setVoicePreference, speakNewOrder
} from './services/orderService';
import {
  connectPersistentBlePrinter, disconnectPersistentBlePrinter,
  reconnectSavedBlePrinter, connectPersistentSerialPrinter,
  printOrderAutomatically
} from './services/thermalPrinterService';
import {
  PRIMARY_OUTLET,
  getCompanyConfig,
  getOutlets,
  getOutletById,
  getDefaultOutletView,
  canRoleAccessView,
  subscribeToCompanyAndOutlets
} from './services/outletService';
import {
  isDeliveryEnabledOutlet,
  getLocalDeliveryOrders,
  subscribeToLocalDelivery,
  readStoredDeliveryAutoPrint,
  claimDeliveryOrderAutoPrint,
  getDeliveryOrderSignatureKey,
  playDeliveryBellSound
} from './services/deliverySandboxService';
import {
  ChefHat, QrCode, Smartphone, Lock, BarChart3, FileText, UtensilsCrossed,
  Menu, X, RefreshCw, ChevronRight, Building2, ShoppingBag, Columns2,
  Volume2, VolumeX, Bell, Mic, Printer, Bluetooth, ChevronDown, Store,
  Maximize2, Minimize2, ShieldCheck, Download, Bike
} from 'lucide-react';
import { syncAppAndCloudData } from './utils/appSync';
import { usePwaInstall } from './hooks/usePwaInstall';

const setDocumentTitle = (title) => {
  if (typeof document !== 'undefined') {
    document.title = title;
  }
};

const AUTH_STORAGE_KEY = 'coc_cafe_authenticated_v1';
const MASTER_AUTH_STORAGE_KEY = 'coc_master_authenticated_v1';
const AUTO_PRINT_MODE_KEY = 'coc_auto_print_bill_mode_v1';
const DEFAULT_TAKE_ORDER_PIN = '3752';
const FULLSCREEN_PREF_KEY = 'coc_desktop_fullscreen_pref_v1';

const isDesktopStandalonePwa = () => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (window.MyfoodcartWindowsPrinter || window.MyfoodcartAndroidPrinter) return false;
  if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: window-controls-overlay)')?.matches
  );
};

const getOutletAuthStorageKey = (outletId) =>
  outletId === PRIMARY_OUTLET.id ? AUTH_STORAGE_KEY : `coc_cafe_authenticated_v1_${outletId}`;

const getPosAuthStorageKey = (outletId) =>
  `coc_pos_authenticated_v1_${outletId}`;

const isPersistentPosOutlet = (outletId) =>
  Boolean(outletId) && outletId !== PRIMARY_OUTLET.id && getDefaultOutletView(outletId) === 'pos';

const isOutletAuthStored = (outletId) => {
  if (typeof window === 'undefined') return false;
  if (
    sessionStorage.getItem(MASTER_AUTH_STORAGE_KEY) === 'true' ||
    sessionStorage.getItem(getOutletAuthStorageKey(outletId)) === 'true'
  ) {
    return true;
  }
  if (isPersistentPosOutlet(outletId)) {
    try {
      return localStorage.getItem(getOutletAuthStorageKey(outletId)) === 'true';
    } catch {
      return false;
    }
  }
  return false;
};

const isPosAuthStored = (outletId) => {
  if (typeof window === 'undefined') return false;
  if (
    isOutletAuthStored(outletId) ||
    sessionStorage.getItem(getPosAuthStorageKey(outletId)) === 'true'
  ) {
    return true;
  }
  if (isPersistentPosOutlet(outletId)) {
    try {
      return localStorage.getItem(getPosAuthStorageKey(outletId)) === 'true';
    } catch {
      return false;
    }
  }
  return false;
};

const isMasterHubHost = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.startsWith('myfoodcart-') || host.startsWith('hoas-');
};

const isStaffRouteTarget = (viewParam, path) => Boolean(
  viewParam === 'pos' || viewParam === 'counter' || viewParam === 'billing' || path.includes('/pos') ||
  viewParam === 'delivery' || viewParam === 'swiggy' || viewParam === 'zomato' || path.includes('/delivery') ||
  viewParam === 'desk' || viewParam === 'split' || path.includes('/desk') ||
  viewParam === 'kitchen' || viewParam === 'dashboard' || path.includes('/kitchen') ||
  viewParam === 'admin' || viewParam === 'owner' || path.includes('/admin') ||
  viewParam === 'menu-manager' || path.includes('/menu-manager') ||
  viewParam === 'statement' || path.includes('/statement') ||
  viewParam === 'reports' || viewParam === 'analytics' || path.includes('/reports') ||
  viewParam === 'qr' || path.includes('/qr') ||
  viewParam === 'profile' || path.includes('/profile')
);

const getOutletIdFromPath = () => {
  if (typeof window === 'undefined') return '';
  const match = window.location.pathname.match(/^\/u\/([^/?#]+)/i);
  return match ? decodeURIComponent(match[1]) : '';
};

const isMasterRouteTarget = () => {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view') || params.get('mode');
  const path = window.location.pathname.toLowerCase();
  const hasExplicitOutlet = Boolean(params.get('outlet') || params.get('restaurant') || getOutletIdFromPath());
  return (
    viewParam === 'master' ||
    path.startsWith('/master') ||
    (isMasterHubHost() && !hasExplicitOutlet && !isStaffRouteTarget(viewParam, path))
  );
};

const getRequestedOutletIdFromUrl = () => {
  if (typeof window === 'undefined') return PRIMARY_OUTLET.id;
  const params = new URLSearchParams(window.location.search);
  const explicit = params.get('outlet') || params.get('restaurant') || getOutletIdFromPath();
  if (explicit) return explicit;

  // Support standalone custom/subdomain per outlet without ?outlet= query parameter
  const host = window.location.hostname.toLowerCase();
  if (
    host &&
    !host.includes('localhost') &&
    !host.startsWith('192.168.') &&
    !host.startsWith('127.0.') &&
    !host.startsWith('172.') &&
    !isMasterHubHost() &&
    !host.startsWith('the-court-of-cravings')
  ) {
    const sub = host.split('.')[0];
    const matched = getOutlets({ includeInactive: true }).find(
      o => !o.isPrimary && (o.id === sub || o.customDomain?.toLowerCase() === host)
    );
    if (matched) return matched.id;
  }

  return PRIMARY_OUTLET.id;
};

const resolveInitialViewParam = () => {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const explicitView = params.get('view') || params.get('mode');
  if (explicitView) return explicitView;
  if (isMasterRouteTarget()) return '';
  const path = window.location.pathname.toLowerCase();
  if (isStaffRouteTarget('', path)) return '';
  const outletId = getRequestedOutletIdFromUrl();
  return getDefaultOutletView(outletId) === 'pos' ? 'pos' : '';
};

const createMonogramFavicon = (name = 'MC') => {
  const letters = String(name || 'MC').slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#231E1B"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#D4B886" font-family="sans-serif" font-size="26" font-weight="800">${letters}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const PORTAL_VIEW_META = {
  kitchen: { subtitle: 'Kitchen Dashboard' },
  pos: { subtitle: 'Counter POS • Order Taking & Billing' },
  delivery: { subtitle: 'Swiggy & Zomato • Live Order Hub' },
  desk: { subtitle: 'Counter Desk • Take Order & Kitchen View' },
  reports: { subtitle: 'Sales, Revenue & Orders Audit Report' },
  statement: { subtitle: 'Daily Settlement & Sales Statement' },
  'menu-manager': { subtitle: 'Menu Manager • Items, Pricing & Photos' },
  qr: { subtitle: 'Official QR Code Stand' },
  profile: { subtitle: 'Outlet Profile & Password Settings' }
};

const resolveViewKeyFromUrl = (viewParam, path, defaultView = 'customer') => {
  if (viewParam === 'delivery' || viewParam === 'swiggy' || viewParam === 'zomato' || path.includes('/delivery')) return 'delivery';
  if (viewParam === 'desk' || viewParam === 'split' || path.includes('/desk')) return 'desk';
  if (viewParam === 'pos' || viewParam === 'counter' || viewParam === 'billing' || path.includes('/pos')) return 'pos';
  if (viewParam === 'kitchen' || viewParam === 'dashboard' || path.includes('/kitchen')) return 'kitchen';
  if (viewParam === 'admin' || viewParam === 'owner' || path.includes('/admin')) return 'reports';
  if (viewParam === 'menu-manager' || path.includes('/menu-manager')) return 'menu-manager';
  if (viewParam === 'statement' || path.includes('/statement')) return 'statement';
  if (viewParam === 'reports' || viewParam === 'analytics' || path.includes('/reports')) return 'reports';
  if (viewParam === 'qr' || path.includes('/qr')) return 'qr';
  if (viewParam === 'profile' || path.includes('/profile')) return 'profile';
  return defaultView === 'pos' ? 'pos' : 'customer';
};

export default function App() {
  const [companyConfig, setCompanyConfig] = useState(() => getCompanyConfig());
  const [outlets, setOutlets] = useState(() => getOutlets({ includeInactive: true }));
  const [currentRestaurantId, setCurrentRestaurantId] = useState(() => getRequestedOutletIdFromUrl());
  const [isMasterAuthenticated, setIsMasterAuthenticated] = useState(() => {
    return typeof window !== 'undefined' ? sessionStorage.getItem(MASTER_AUTH_STORAGE_KEY) === 'true' : false;
  });
  const [isCafeAuthenticated, setIsCafeAuthenticated] = useState(() => {
    return isOutletAuthStored(getRequestedOutletIdFromUrl());
  });
  const [isPosAuthenticated, setIsPosAuthenticated] = useState(() => {
    return isPosAuthStored(getRequestedOutletIdFromUrl());
  });
  const [showMasterAuthModal, setShowMasterAuthModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    return isMasterRouteTarget() && sessionStorage.getItem(MASTER_AUTH_STORAGE_KEY) !== 'true';
  });
  const [isSyncingApp, setIsSyncingApp] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => (
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  ));
  const { canShowInstall, isInstalled, triggerInstall } = usePwaInstall();
  const canPromptAndroidOrPwaInstall = canShowInstall || (
    !isInstalled && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '')
  );

  const [activeView, setActiveView] = useState(() => {
    if (typeof window === 'undefined') return 'customer';
    const viewParam = resolveInitialViewParam();
    const path = window.location.pathname.toLowerCase();
    const targetOutletId = getRequestedOutletIdFromUrl();
    const targetOutlet = getOutletById(targetOutletId);
    const isMasterAuth = sessionStorage.getItem(MASTER_AUTH_STORAGE_KEY) === 'true';
    const isAuth = isOutletAuthStored(targetOutletId);
    const isPosAuth = isPosAuthStored(targetOutletId);
    const role = isMasterAuth ? 'master' : isAuth ? 'admin' : isPosAuth ? 'cashier' : null;

    if (isMasterRouteTarget()) {
      return 'master';
    }
    const requestedView = resolveViewKeyFromUrl(viewParam, path, targetOutlet.defaultView);
    if (requestedView !== 'customer' && canRoleAccessView(targetOutlet, role, requestedView)) {
      return requestedView;
    }
    return targetOutlet.defaultView === 'pos' ? 'pos' : 'customer';
  });

  const [showAuthModal, setShowAuthModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (isMasterRouteTarget()) return false;
    const viewParam = resolveInitialViewParam();
    const path = window.location.pathname.toLowerCase();
    const targetOutletId = getRequestedOutletIdFromUrl();
    const targetOutlet = getOutletById(targetOutletId);
    const isMasterAuth = sessionStorage.getItem(MASTER_AUTH_STORAGE_KEY) === 'true';
    const isAuth = isOutletAuthStored(targetOutletId);
    const isPosAuth = isPosAuthStored(targetOutletId);
    const role = isMasterAuth ? 'master' : isAuth ? 'admin' : isPosAuth ? 'cashier' : null;
    const requestedView = resolveViewKeyFromUrl(viewParam, path, targetOutlet.defaultView);
    return requestedView !== 'customer' && !canRoleAccessView(targetOutlet, role, requestedView);
  });

  const [pendingView, setPendingView] = useState(() => {
    if (typeof window === 'undefined') return null;
    if (isMasterRouteTarget()) return null;
    const viewParam = resolveInitialViewParam();
    const path = window.location.pathname.toLowerCase();
    const targetOutletId = getRequestedOutletIdFromUrl();
    const targetOutlet = getOutletById(targetOutletId);
    const isMasterAuth = sessionStorage.getItem(MASTER_AUTH_STORAGE_KEY) === 'true';
    const isAuth = isOutletAuthStored(targetOutletId);
    const isPosAuth = isPosAuthStored(targetOutletId);
    const role = isMasterAuth ? 'master' : isAuth ? 'admin' : isPosAuth ? 'cashier' : null;
    const requestedView = resolveViewKeyFromUrl(viewParam, path, targetOutlet.defaultView);
    if (requestedView !== 'customer' && !canRoleAccessView(targetOutlet, role, requestedView)) {
      return requestedView;
    }
    return null;
  });

  useEffect(() => {
    const unsubscribe = subscribeToCompanyAndOutlets(
      (nextOutlets) => setOutlets(nextOutlets),
      (nextCompany) => setCompanyConfig(nextCompany)
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncFs);

    let attempted = false;
    const onFirstInteract = (e) => {
      if (attempted) return;
      if (!isDesktopStandalonePwa()) return;
      if (localStorage.getItem(FULLSCREEN_PREF_KEY) === 'off') return;
      if (document.fullscreenElement) {
        attempted = true;
        return;
      }
      const targetEl = e.target instanceof Element ? e.target : null;
      if (targetEl && targetEl.closest('button[id*="printer"], button[id*="port"], #nav-fullscreen-btn')) {
        return;
      }
      attempted = true;
      document.documentElement.requestFullscreen?.().catch(() => {});
    };

    window.addEventListener('click', onFirstInteract, true);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      window.removeEventListener('click', onFirstInteract, true);
    };
  }, []);

  const handleToggleFullscreen = async () => {
    if (typeof document === 'undefined') return;
    try {
      if (document.fullscreenElement) {
        localStorage.setItem(FULLSCREEN_PREF_KEY, 'off');
        await document.exitFullscreen();
      } else {
        localStorage.setItem(FULLSCREEN_PREF_KEY, 'on');
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection if unsupported
    }
  };

  const activeOutlet = outlets.find(o => o.id === currentRestaurantId) || getOutletById(currentRestaurantId);
  const currentRole = isMasterAuthenticated
    ? 'master'
    : isCafeAuthenticated
      ? 'admin'
      : isPosAuthenticated
        ? 'cashier'
        : null;

  const isPortalDeliverySession =
    Boolean(currentRole) &&
    activeView !== 'customer' &&
    activeView !== 'master' &&
    isDeliveryEnabledOutlet(currentRestaurantId);

  const [deliveryAutoPrintBanner, setDeliveryAutoPrintBanner] = useState({ text: '', isError: false });
  const deliveryPrintQueueRef = useRef(Promise.resolve());
  const deliveryContextRef = useRef({ outlet: activeOutlet, view: activeView });
  useEffect(() => {
    deliveryContextRef.current = { outlet: activeOutlet, view: activeView };
  }, [activeOutlet, activeView]);

  // Portal-wide Swiggy/Zomato Auto-Print: runs continuously across Take Order, Swiggy/Zomato, Kitchen, Reports & Desktop App
  useEffect(() => {
    if (!isPortalDeliverySession || typeof window === 'undefined') return undefined;

    let active = true;
    let bannerTimer = null;
    const seenSigKeys = new Set(
      getLocalDeliveryOrders(currentRestaurantId)
        .map(o => getDeliveryOrderSignatureKey(o))
        .filter(Boolean)
    );
    let hydrated = false;

    const showBanner = (text, isError = false) => {
      if (!active) return;
      setDeliveryAutoPrintBanner({ text, isError });
      if (bannerTimer) clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => {
        if (active) setDeliveryAutoPrintBanner({ text: '', isError: false });
      }, isError ? 6500 : 4500);
    };

    const enqueueAutoPrintOrders = (ordersList) => {
      const autoEnabled = readStoredDeliveryAutoPrint(currentRestaurantId);
      if (!autoEnabled || !Array.isArray(ordersList) || ordersList.length === 0) return;

      const sortedOldestFirst = [...ordersList].sort(
        (a, b) => (Date.parse(a?.createdAt) || 0) - (Date.parse(b?.createdAt) || 0)
      );

      sortedOldestFirst.forEach((ord) => {
        if (!claimDeliveryOrderAutoPrint(currentRestaurantId, ord)) return;
        const platLabel = (ord.platform || ord.orderSource) === 'zomato' ? 'Zomato' : 'Swiggy';
        const platTag = ord.platformOrderId ? ` (${ord.platformOrderId})` : '';

        deliveryPrintQueueRef.current = deliveryPrintQueueRef.current.then(async () => {
          if (!active) return;
          showBanner(`New ${platLabel} #${ord.id}${platTag} — Auto-printing to Counter printer...`, false);
          let guardTimer = null;
          try {
            const targetOutlet = deliveryContextRef.current.outlet || getOutletById(currentRestaurantId);
            const printPromise = printOrderAutomatically(ord, targetOutlet, () => {});
            const guardPromise = new Promise((_, reject) => {
              guardTimer = setTimeout(() => {
                reject(new Error('Auto-print timed out. Check printer connection.'));
              }, 28000);
            });
            const msg = await Promise.race([printPromise, guardPromise]);
            showBanner(
              typeof msg === 'string'
                ? `${platLabel} #${ord.id}: ${msg}`
                : `Printed ${platLabel} #${ord.id}!`,
              false
            );
          } catch (err) {
            showBanner(
              `${platLabel} #${ord.id}${platTag} received — ${err?.message || 'Check printer connection'}`,
              true
            );
          } finally {
            if (guardTimer) clearTimeout(guardTimer);
          }
        });
      });
    };

    const unsubDelivery = subscribeToLocalDelivery(currentRestaurantId, ({ orders, source }) => {
      if (source !== 'firebase' || !Array.isArray(orders)) return;

      if (!hydrated) {
        const nowMs = Date.now();
        const recentNewOrders = orders.filter((o) => {
          if (!o?.id || o.isSampleDemo || o.status !== 'new') return false;
          const createdMs = Date.parse(o.createdAt);
          if (!Number.isFinite(createdMs)) return false;
          const ageMs = nowMs - createdMs;
          return ageMs >= -60000 && ageMs <= 180000;
        });
        orders.forEach((o) => {
          const sig = getDeliveryOrderSignatureKey(o);
          if (sig) seenSigKeys.add(sig);
        });
        hydrated = true;
        if (recentNewOrders.length > 0) {
          enqueueAutoPrintOrders(recentNewOrders);
        }
        return;
      }

      const brandNewOrders = orders.filter((o) => {
        const sig = getDeliveryOrderSignatureKey(o);
        return sig && !seenSigKeys.has(sig) && o.status === 'new' && !o.isSampleDemo;
      });
      orders.forEach((o) => {
        const sig = getDeliveryOrderSignatureKey(o);
        if (sig) seenSigKeys.add(sig);
      });

      if (brandNewOrders.length > 0) {
        const currentView = deliveryContextRef.current.view;
        if (currentView !== 'kitchen' && currentView !== 'desk') {
          playDeliveryBellSound();
        }
        enqueueAutoPrintOrders(brandNewOrders);
      }
    });

    return () => {
      active = false;
      if (bannerTimer) clearTimeout(bannerTimer);
      unsubDelivery();
    };
  }, [currentRestaurantId, isPortalDeliverySession]);
  const canView = (view) => canRoleAccessView(activeOutlet, currentRole, view);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isMasterScreen = activeView === 'master' || (showMasterAuthModal && !isMasterAuthenticated);
    const faviconEl = document.querySelector('link[rel="icon"]');
    if (faviconEl) {
      faviconEl.href = isMasterScreen
        ? (companyConfig.companyLogo && companyConfig.companyLogo !== '/myfoodcart-square.jpg'
            ? companyConfig.companyLogo
            : '/myfoodcart-favicon.png')
        : (activeOutlet.logo || createMonogramFavicon(activeOutlet.name));
    }
    const appleIconEl = document.querySelector('link[rel="apple-touch-icon"]');
    if (appleIconEl) {
      appleIconEl.href = isMasterScreen
        ? '/myfoodcart-app-icon.png'
        : activeOutlet.id === PRIMARY_OUTLET.id
          ? '/coc-app-icon.png'
          : activeOutlet.id === 'mysuru-express'
            ? '/mysuru-express-app-icon.png'
            : (activeOutlet.logo || '/myfoodcart-app-icon.png');
    }
    const isScopedHub = isMasterHubHost() || window.location.pathname.startsWith('/u/') || window.location.pathname.startsWith('/master');
    if (isScopedHub && typeof window !== 'undefined') {
      const canonicalUrl = new URL(window.location.href);
      let changed = false;
      if (isMasterScreen) {
        if (!canonicalUrl.pathname.startsWith('/master')) {
          canonicalUrl.pathname = '/master/';
          changed = true;
        }
        if (canonicalUrl.searchParams.has('view') || canonicalUrl.searchParams.has('mode')) {
          canonicalUrl.searchParams.delete('view');
          canonicalUrl.searchParams.delete('mode');
          changed = true;
        }
      } else if (activeOutlet.id === currentRestaurantId) {
        const expectedPath = `/u/${encodeURIComponent(activeOutlet.id)}/`;
        if (canonicalUrl.pathname !== expectedPath) {
          canonicalUrl.pathname = expectedPath;
          changed = true;
        }
        if (canonicalUrl.searchParams.has('outlet') || canonicalUrl.searchParams.has('restaurant')) {
          canonicalUrl.searchParams.delete('outlet');
          canonicalUrl.searchParams.delete('restaurant');
          changed = true;
        }
      }
      if (changed) {
        window.history.replaceState({}, '', canonicalUrl.toString());
      }
    }

    const manifestEl = document.querySelector('link[rel="manifest"]');
    if (manifestEl) {
      if (isMasterScreen) {
        manifestEl.href = isScopedHub ? '/api/manifest?mode=master&scoped=1' : '/api/manifest?mode=master';
      } else {
        const mParams = new URLSearchParams();
        mParams.set('outlet', activeOutlet.id);
        mParams.set('name', activeOutlet.name);
        if (isScopedHub) {
          mParams.set('scoped', '1');
        }
        if (activeView && activeView !== 'customer') {
          mParams.set('view', activeView);
        }
        manifestEl.href = `/api/manifest?${mParams.toString()}`;
      }
    }
    if (isMasterScreen) {
      setDocumentTitle(`${companyConfig.companyName} • Master Flow`);
      return;
    }
    if (activeView === 'customer') {
      setDocumentTitle(`${activeOutlet.name}${activeOutlet.tagline ? ` • ${activeOutlet.tagline}` : ''}`);
      return;
    }
    const meta = PORTAL_VIEW_META[activeView];
    setDocumentTitle(`${activeOutlet.name} | ${meta ? meta.subtitle : 'Menu'}`);
  }, [activeView, currentRestaurantId, activeOutlet.id, activeOutlet.name, activeOutlet.tagline, activeOutlet.logo, companyConfig.companyName, companyConfig.companyLogo, showMasterAuthModal, isMasterAuthenticated]);

  // Listen to browser navigation popstate
  useEffect(() => {
    const handleUrlChange = () => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const viewParam = params.get('view') || params.get('mode');
      const path = window.location.pathname.toLowerCase();
      const targetOutletId = getRequestedOutletIdFromUrl();
      const targetOutlet = getOutletById(targetOutletId);
      setCurrentRestaurantId(targetOutletId);

      const isMasterAuth = sessionStorage.getItem(MASTER_AUTH_STORAGE_KEY) === 'true';
      const isAuth = isOutletAuthStored(targetOutletId);
      const isPosAuth = isPosAuthStored(targetOutletId);
      const nextRole = isMasterAuth ? 'master' : isAuth ? 'admin' : isPosAuth ? 'cashier' : null;
      setIsMasterAuthenticated(isMasterAuth);
      setIsCafeAuthenticated(isAuth);
      setIsPosAuthenticated(isPosAuth);

      if (isMasterRouteTarget()) {
        setActiveView('master');
        if (!isMasterAuth) {
          setShowMasterAuthModal(true);
        }
        return;
      }
      const requestedView = resolveViewKeyFromUrl(viewParam, path, targetOutlet.defaultView);
      if (requestedView === 'customer') {
        setActiveView('customer');
      } else if (canRoleAccessView(targetOutlet, nextRole, requestedView)) {
        setActiveView(requestedView);
      } else {
        setPendingView(requestedView);
        setShowAuthModal(true);
      }
    };

    window.addEventListener('popstate', handleUrlChange);
    return () => window.removeEventListener('popstate', handleUrlChange);
  }, []);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Shared Kitchen Feed audio & printer controls (accessible from both desktop bar and mobile ☰ drawer)
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [selectedVoice, setSelectedVoice] = useState(() => getVoicePreference());
  const [autoPrintMode, setAutoPrintMode] = useState(() => {
    if (typeof window === 'undefined') return 'off';
    const saved = localStorage.getItem(AUTO_PRINT_MODE_KEY);
    if (saved === 'serial') return 'serial';
    return 'off';
  });
  const [printStatusMsg, setPrintStatusMsg] = useState('');
  const [printErrorMsg, setPrintErrorMsg] = useState('');

  // Attempt silent BLE reconnect after reload when user previously used Bluetooth Auto-Print
  useEffect(() => {
    if (typeof window === 'undefined' || !isCafeAuthenticated) return;
    if (localStorage.getItem(AUTO_PRINT_MODE_KEY) !== 'ble') return;

    let active = true;
    reconnectSavedBlePrinter(() => {
      setAutoPrintMode('off');
      setPrintErrorMsg('Bluetooth printer disconnected. Tap Auto-Print in Menu to reconnect.');
    }).then(label => {
      if (active && label) {
        setAutoPrintMode('ble');
        setPrintStatusMsg(`Bluetooth printer reconnected: ${label}`);
        setTimeout(() => setPrintStatusMsg(''), 3500);
      }
    });
    return () => {
      active = false;
    };
  }, [isCafeAuthenticated]);

  const currentVoiceObj = VOICE_OPTIONS.find(v => v.id === selectedVoice) || VOICE_OPTIONS[0];

  const handleToggleSound = () => {
    unlockAudio();
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      playNewOrderAlert('101', selectedVoice);
    }
  };

  const handleVoiceChange = (e) => {
    const newVoice = e.target.value;
    setSelectedVoice(newVoice);
    setVoicePreference(newVoice);
    unlockAudio();
    if (soundEnabled) {
      if (newVoice === 'chime-only') {
        playChime();
      } else {
        const voiceObj = VOICE_OPTIONS.find(v => v.id === newVoice);
        const voiceLabel = voiceObj ? voiceObj.label.replace(/^[^\w]+/, '') : 'Voice updated';
        speakNewOrder(`Voice set to ${voiceLabel}. New order received.`, newVoice);
      }
    }
  };

  const handleTestBell = () => {
    unlockAudio();
    playNewOrderAlert('101', selectedVoice);
  };

  const handleAutoPrintModeChange = async (e) => {
    const nextMode = e.target.value;
    setPrintErrorMsg('');
    setPrintStatusMsg('');

    if (nextMode === 'off') {
      disconnectPersistentBlePrinter();
      setAutoPrintMode('off');
      localStorage.setItem(AUTO_PRINT_MODE_KEY, 'off');
      return;
    }

    if (nextMode === 'ble') {
      try {
        setPrintStatusMsg('Connecting Bluetooth printer...');
        let name = await reconnectSavedBlePrinter(() => {
          setAutoPrintMode('off');
          setPrintErrorMsg('Bluetooth printer disconnected. Tap Auto-Print Bill to reconnect.');
        });
        if (!name) {
          name = await connectPersistentBlePrinter(() => {
            setAutoPrintMode('off');
            setPrintErrorMsg('Bluetooth printer disconnected. Tap Auto-Print Bill to reconnect.');
          });
        }
        setAutoPrintMode('ble');
        localStorage.setItem(AUTO_PRINT_MODE_KEY, 'ble');
        setPrintStatusMsg(`Auto-Print Bill connected: ${name}`);
        setTimeout(() => setPrintStatusMsg(''), 4000);
      } catch (err) {
        setPrintStatusMsg('');
        if (err?.name !== 'NotFoundError') {
          setPrintErrorMsg(err?.message || 'Could not connect Bluetooth printer.');
        }
        setAutoPrintMode('off');
      }
      return;
    }

    if (nextMode === 'serial') {
      try {
        await connectPersistentSerialPrinter();
        setAutoPrintMode('serial');
        localStorage.setItem(AUTO_PRINT_MODE_KEY, 'serial');
        setPrintStatusMsg('Auto-Print Bill ON (Serial Printer Ready)');
        setTimeout(() => setPrintStatusMsg(''), 3500);
      } catch (err) {
        if (err?.name !== 'NotFoundError') {
          setPrintErrorMsg(err?.message || 'Could not connect serial printer.');
        }
        setAutoPrintMode('off');
      }
    }
  };

  const navigateTo = (view, overrideOutletId = null, overrideRole = null) => {
    setIsMobileMenuOpen(false);
    const targetOutletId = overrideOutletId || currentRestaurantId;

    if (view === 'master') {
      if (!isMasterAuthenticated) {
        setShowMasterAuthModal(true);
        return;
      }
      setActiveView('master');
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('outlet');
        url.searchParams.delete('restaurant');
        if (isMasterHubHost() || url.pathname.startsWith('/master') || url.pathname.startsWith('/u/')) {
          url.pathname = '/master/';
          url.searchParams.delete('view');
          url.searchParams.delete('mode');
        } else {
          url.searchParams.set('view', 'master');
        }
        window.history.pushState({}, '', url.toString());
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (overrideOutletId && overrideOutletId !== currentRestaurantId) {
      setCurrentRestaurantId(overrideOutletId);
    }

    const targetOutlet = outlets.find(o => o.id === targetOutletId) || getOutletById(targetOutletId);
    const resolvedTargetView = view === 'customer' && targetOutlet.defaultView === 'pos' ? 'pos' : view;
    const nextAuth = overrideRole === 'admin' || isMasterAuthenticated || isOutletAuthStored(targetOutletId);
    const nextPosAuth = nextAuth || overrideRole === 'cashier' || isPosAuthStored(targetOutletId);
    setIsCafeAuthenticated(nextAuth);
    setIsPosAuthenticated(nextPosAuth);

    const nextRole = isMasterAuthenticated
      ? 'master'
      : nextAuth
        ? 'admin'
        : nextPosAuth
          ? 'cashier'
          : null;

    if (resolvedTargetView !== 'customer' && !canRoleAccessView(targetOutlet, nextRole, resolvedTargetView)) {
      setPendingView(resolvedTargetView);
      setShowAuthModal(true);
      return;
    }

    setActiveView(resolvedTargetView);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('restaurant');
      const useScopedPath = isMasterHubHost() || url.pathname.startsWith('/u/') || url.pathname.startsWith('/master');
      if (useScopedPath) {
        url.pathname = `/u/${encodeURIComponent(targetOutletId)}/`;
        url.searchParams.delete('outlet');
      } else if (targetOutletId === PRIMARY_OUTLET.id) {
        url.searchParams.delete('outlet');
      } else {
        url.searchParams.set('outlet', targetOutletId);
      }
      if (resolvedTargetView === 'customer') {
        url.searchParams.delete('view');
        url.searchParams.delete('mode');
      } else {
        url.searchParams.set('view', resolvedTargetView);
      }
      window.history.pushState({}, '', url.toString());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenOutletView = (outletId, view) => {
    navigateTo(view, outletId);
  };

  const handleMasterAuthSuccess = () => {
    setIsMasterAuthenticated(true);
    setIsCafeAuthenticated(true);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(MASTER_AUTH_STORAGE_KEY, 'true');
    }
    setShowMasterAuthModal(false);
    setActiveView('master');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('outlet');
      url.searchParams.delete('restaurant');
      if (isMasterHubHost() || url.pathname.startsWith('/master') || url.pathname.startsWith('/u/')) {
        url.pathname = '/master/';
        url.searchParams.delete('view');
        url.searchParams.delete('mode');
      } else {
        url.searchParams.set('view', 'master');
      }
      window.history.pushState({}, '', url.toString());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLockMaster = () => {
    setIsMobileMenuOpen(false);
    setIsMasterAuthenticated(false);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(MASTER_AUTH_STORAGE_KEY);
    }
    setIsCafeAuthenticated(isOutletAuthStored(currentRestaurantId));
    if (isMasterHubHost()) {
      setActiveView('master');
      setShowMasterAuthModal(true);
      return;
    }
    navigateTo('customer');
  };

  const handleAuthSuccess = (unlockedRole = 'admin') => {
    const target = pendingView || (getDefaultOutletView(currentRestaurantId) === 'pos' ? 'pos' : 'kitchen');
    const resolvedRole = unlockedRole === 'cashier' ? 'cashier' : 'admin';
    if (resolvedRole === 'cashier') {
      setIsPosAuthenticated(true);
      if (typeof window !== 'undefined') {
        const key = getPosAuthStorageKey(currentRestaurantId);
        sessionStorage.setItem(key, 'true');
        if (isPersistentPosOutlet(currentRestaurantId)) {
          try {
            localStorage.setItem(key, 'true');
          } catch {
            // Ignore storage quota issues
          }
        }
      }
    } else {
      setIsCafeAuthenticated(true);
      setIsPosAuthenticated(true);
      if (typeof window !== 'undefined') {
        const key = getOutletAuthStorageKey(currentRestaurantId);
        sessionStorage.setItem(key, 'true');
        if (isPersistentPosOutlet(currentRestaurantId)) {
          try {
            localStorage.setItem(key, 'true');
          } catch {
            // Ignore storage quota issues
          }
        }
      }
    }
    setShowAuthModal(false);
    setPendingView(null);
    navigateTo(target, null, resolvedRole);
  };

  const handleAuthCancel = () => {
    setShowAuthModal(false);
    setPendingView(null);
    if (activeOutlet.defaultView === 'pos') {
      if (!canView(activeView)) {
        setActiveView('pos');
      }
      return;
    }
    // If current screen isn't permitted without auth, fall back to customer menu
    if (activeView !== 'customer' && !canView(activeView)) {
      setActiveView('customer');
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('view');
        url.searchParams.delete('mode');
        window.history.pushState({}, '', url.toString());
      }
    }
  };

  const handleLockCafe = () => {
    if (
      typeof window !== 'undefined' &&
      isPersistentPosOutlet(currentRestaurantId) &&
      !window.confirm('Lock Counter POS? You will need the PIN to unlock again.')
    ) {
      return;
    }
    setIsMobileMenuOpen(false);
    setIsCafeAuthenticated(false);
    setIsPosAuthenticated(false);
    if (typeof window !== 'undefined') {
      const outletKey = getOutletAuthStorageKey(currentRestaurantId);
      const posKey = getPosAuthStorageKey(currentRestaurantId);
      sessionStorage.removeItem(outletKey);
      sessionStorage.removeItem(posKey);
      sessionStorage.removeItem(MASTER_AUTH_STORAGE_KEY);
      try {
        localStorage.removeItem(outletKey);
        localStorage.removeItem(posKey);
      } catch {
        // Ignore storage error
      }
    }
    setIsMasterAuthenticated(false);
    if (activeOutlet.defaultView === 'pos' || getDefaultOutletView(currentRestaurantId) === 'pos') {
      setActiveView('pos');
      setPendingView('pos');
      setShowAuthModal(true);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.set('view', 'pos');
        url.searchParams.delete('mode');
        window.history.pushState({}, '', url.toString());
      }
      return;
    }
    navigateTo('customer');
  };

  const renderDesktopNavButtons = () => {
    const supportsDeliveryHub = isDeliveryEnabledOutlet(currentRestaurantId);
    const navItems = [
      {
        view: 'pos',
        label: 'Take Order',
        icon: ShoppingBag,
        title: 'Counter POS • Order Taking & Billing',
        primary: (activeOutlet.defaultView === 'pos' && activeView === 'kitchen' && !isCafeAuthenticated) || activeView === 'delivery'
      },
      ...(supportsDeliveryHub ? [{
        view: 'delivery',
        label: 'Swiggy / Zomato',
        icon: Bike,
        title: 'Swiggy & Zomato • Live Order Dashboard',
        deliveryNav: true
      }] : []),
      {
        view: 'kitchen',
        label: 'Kitchen',
        icon: ChefHat,
        title: 'Live Kitchen Feed'
      },
      {
        view: 'reports',
        label: 'Reports',
        icon: BarChart3,
        title: 'Sales & Audit Reports'
      },
      {
        view: 'statement',
        label: 'Statement',
        icon: FileText,
        title: 'Daily Settlement Statement'
      },
      {
        view: 'menu-manager',
        label: 'Menu Manager',
        icon: UtensilsCrossed,
        title: 'Add, Edit & Price Menu Dishes'
      },
      {
        view: 'qr',
        label: 'QR Stand',
        icon: QrCode,
        title: 'View Table & Counter QR Stand'
      },
      {
        view: 'profile',
        label: 'Profile',
        icon: Store,
        title: 'Outlet Profile & Password Settings'
      }
    ].filter((item) => item.view !== activeView && canView(item.view));

    return (
      <>
        {navItems.map((item) => {
          const IconComp = item.icon;
          return (
            <button
              key={item.view}
              type="button"
              className={`btn-admin-nav ${item.primary ? 'primary' : ''} ${item.deliveryNav ? 'delivery-nav-btn' : ''}`}
              onClick={() => navigateTo(item.view)}
              title={item.title}
              id={item.deliveryNav ? 'nav-delivery-btn' : undefined}
            >
              <IconComp size={14} />
              <span>{item.label}</span>
            </button>
          );
        })}
        {activeOutlet.defaultView !== 'pos' && isCafeAuthenticated && activeView === 'qr' && (
          <button
            className="btn-admin-nav primary"
            onClick={() => navigateTo('customer')}
            title="Open Customer Menu"
          >
            <Smartphone size={14} />
            <span>Menu</span>
          </button>
        )}
        {!isCafeAuthenticated && !isMasterAuthenticated && (
          <button
            type="button"
            className="btn-admin-nav"
            onClick={() => navigateTo('reports')}
            title="Enter Admin PIN to open Reports, Menu Manager & Profile"
            id="nav-admin-unlock-btn"
          >
            <ShieldCheck size={14} />
            <span>Admin</span>
          </button>
        )}
        {typeof document !== 'undefined' && typeof document.documentElement?.requestFullscreen === 'function' && (
          <button
            type="button"
            className="btn-admin-nav"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen (Esc / F11)' : 'Fullscreen (Hide top bar)'}
            id="nav-fullscreen-btn"
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
          </button>
        )}
        <button
          className="btn-admin-nav lock-btn"
          onClick={handleLockCafe}
          title="Lock Portal"
        >
          <Lock size={13} />
          <span>Lock</span>
        </button>
      </>
    );
  };

  const renderPortalHeader = () => {
    const meta = PORTAL_VIEW_META[activeView] || PORTAL_VIEW_META.kitchen;
    return (
      <header className="cafe-management-bar no-print">
        <div className="cafe-admin-brand">
          {activeOutlet.logoWhite || activeOutlet.logo ? (
            <img
              src={activeOutlet.logoWhite || activeOutlet.logo}
              alt={activeOutlet.name}
              className="nav-logo"
            />
          ) : (
            <div className="outlet-monogram-badge">
              {activeOutlet.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h2>{activeOutlet.name.toUpperCase()}</h2>
            <p>{meta.subtitle}</p>
          </div>
        </div>

        {/* Desktop Header Buttons */}
        <div className="cafe-admin-actions">
          {isMasterAuthenticated && (
            <button
              className="btn-admin-nav active-nav"
              onClick={() => navigateTo('master')}
              title={`Return to ${companyConfig.companyName} Master Flow`}
              id="nav-back-master-btn"
            >
              <img
                src={!companyConfig.companyLogo || companyConfig.companyLogo === '/myfoodcart-square.jpg' || companyConfig.companyLogo === '/hoas-logo.jpg' ? '/myfoodcart-circle.jpg' : companyConfig.companyLogo}
                alt={companyConfig.companyName}
                className="master-mini-logo"
              />
              <span>{companyConfig.companyName}</span>
            </button>
          )}
          {renderDesktopNavButtons()}
        </div>

        {/* Mobile Header Quick Icon (Icon Only on non-COC Outlets) + 3-Line Menu Trigger */}
        <div className="mobile-header-right">
          {currentRestaurantId !== 'court-diyanvi' && Boolean(currentRole) && (
            <div className="mobile-header-icon-actions">
              {activeView === 'delivery' && canView('pos') && (
                <button
                  type="button"
                  className="mobile-header-icon-btn"
                  onClick={() => navigateTo('pos')}
                  aria-label="Counter POS"
                  title="Switch to Counter POS"
                  id="mobile-header-pos-icon-btn"
                >
                  <ShoppingBag size={18} />
                </button>
              )}
              {activeView === 'pos' && canView('delivery') && (
                <button
                  type="button"
                  className="mobile-header-icon-btn delivery"
                  onClick={() => navigateTo('delivery')}
                  aria-label="Swiggy / Zomato"
                  title="Open Swiggy / Zomato Dashboard"
                  id="mobile-header-delivery-icon-btn"
                >
                  <Bike size={19} />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            className="mobile-menu-toggle-btn"
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Open Navigation Menu"
            id="mobile-app-menu-btn"
          >
            <Menu size={20} />
          </button>
        </div>
      </header>
    );
  };

  return (
    <div className={activeView === 'customer' && !(showMasterAuthModal && !isMasterAuthenticated) ? 'app-wrapper' : 'cafe-wrapper'}>
      {isPortalDeliverySession && deliveryAutoPrintBanner.text && (
        <div
          className="no-print"
          id="portal-delivery-autoprint-banner"
          style={{
            position: 'fixed',
            bottom: '1rem',
            right: '1rem',
            zIndex: 1200,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.58rem 0.9rem',
            borderRadius: '10px',
            fontSize: '0.82rem',
            fontWeight: 700,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.22)',
            border: deliveryAutoPrintBanner.isError ? '1px solid #FCA5A5' : '1px solid #86EFAC',
            background: deliveryAutoPrintBanner.isError ? '#FEF2F2' : '#ECFDF5',
            color: deliveryAutoPrintBanner.isError ? '#991B1B' : '#065F46'
          }}
        >
          <Bike size={15} />
          <span>{deliveryAutoPrintBanner.text}</span>
        </div>
      )}
      {/* ====================================================================
          0. MASTER FLOW OWNER PORTAL (MYFOODCART ALL OUTLETS CONTROL)
          ==================================================================== */}
      {activeView === 'master' && isMasterAuthenticated && (
        <MasterDashboard
          onOpenOutletView={handleOpenOutletView}
          onLockMaster={handleLockMaster}
        />
      )}

      {activeView === 'master' && !isMasterAuthenticated && !showMasterAuthModal && (
        <div className="reports-page-wrapper" style={{ maxWidth: '420px', margin: '4rem auto', padding: '1rem' }}>
          <div className="reports-toolbar-card" style={{ textAlign: 'center', padding: '2rem 1.5rem', flexDirection: 'column', alignItems: 'center', gap: '0.85rem' }}>
            <img
              src={!companyConfig.companyLogo || companyConfig.companyLogo === '/myfoodcart-square.jpg' || companyConfig.companyLogo === '/hoas-logo.jpg' ? '/myfoodcart-circle.jpg' : companyConfig.companyLogo}
              alt={companyConfig.companyName}
              style={{ width: '56px', height: '56px', borderRadius: '50%', objectFit: 'contain', border: '1.5px solid #D4B886', background: '#FFFFFF', margin: '0 auto' }}
            />
            <div>
              <h2 className="reports-headline" style={{ fontSize: '1.12rem', marginBottom: '0.25rem' }}>
                {companyConfig.companyName.toUpperCase()} • MASTER FLOW
              </h2>
              <p className="reports-subhead">Multi-Outlet Command &amp; Analytics Hub</p>
            </div>
            <button
              type="button"
              className="btn-admin-nav primary"
              style={{ padding: '0.55rem 1.15rem', fontSize: '0.84rem', justifyContent: 'center', width: 'auto' }}
              onClick={() => setShowMasterAuthModal(true)}
              id="master-locked-unlock-btn"
            >
              <Lock size={14} />
              <span>Unlock Master Hub</span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          1. CUSTOMER (USER) VERSION: ONLY ON QR-MENU OUTLETS (HIDDEN WHEN defaultView === 'pos')
          ==================================================================== */}
      {activeView === 'customer' && activeOutlet.defaultView !== 'pos' && !(showMasterAuthModal && !isMasterAuthenticated) && (
        <>
          {/* Customer Food Menu with single unified header */}
          <CustomerMenu 
            restaurantId={currentRestaurantId} 
            onOpenStaffPortal={() => navigateTo('kitchen')}
            onOpenTakeOrder={() => navigateTo('pos')}
          />

          {/* Customer Footer — Stealth Mode (No cross-outlet or Master Flow links) */}
          <footer className="customer-clean-footer">
            <div className="footer-brand-info">
              <p className="footer-title">{activeOutlet.name.toUpperCase()}</p>
              <p className="footer-sub">{activeOutlet.tagline || 'Fresh Cafe & Kitchen'}</p>
            </div>
          </footer>
        </>
      )}

      {/* ====================================================================
          1B. LOCKED COUNTER POS SCREEN (FOR OUTLETS WITHOUT CUSTOMER QR MENU)
          ==================================================================== */}
      {(activeOutlet.defaultView === 'pos' && (activeView === 'customer' || !canView(activeView))) && activeView !== 'master' && !(showMasterAuthModal && !isMasterAuthenticated) && (
        <div className="reports-page-wrapper" style={{ maxWidth: '420px', margin: '4rem auto', padding: '1rem' }}>
          <div className="reports-toolbar-card" style={{ textAlign: 'center', padding: '2rem 1.5rem', flexDirection: 'column', alignItems: 'center', gap: '0.85rem' }}>
            {activeOutlet.logoWhite || activeOutlet.logo ? (
              <img
                src={activeOutlet.logoWhite || activeOutlet.logo}
                alt={activeOutlet.name}
                style={{ width: '58px', height: '58px', borderRadius: '50%', objectFit: 'contain', border: '1.5px solid #D4B886', background: '#1C1917', margin: '0 auto' }}
              />
            ) : (
              <div className="outlet-monogram-badge" style={{ width: '54px', height: '54px', fontSize: '1.05rem' }}>
                {activeOutlet.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <h2 className="reports-headline" style={{ fontSize: '1.15rem', marginBottom: '0.25rem' }}>
                {activeOutlet.name.toUpperCase()}
              </h2>
              <p className="reports-subhead">
                {activeOutlet.branchName ? `${activeOutlet.branchName} • Counter POS & Kitchen` : 'Counter POS & Kitchen Portal'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn-admin-nav primary"
                style={{ padding: '0.58rem 1.25rem', fontSize: '0.86rem', justifyContent: 'center', width: 'auto' }}
                onClick={() => {
                  setPendingView('pos');
                  setShowAuthModal(true);
                }}
                id="pos-locked-unlock-btn"
              >
                <Lock size={14} />
                <span>Unlock Counter POS</span>
              </button>
              <button
                type="button"
                className="btn-admin-nav"
                style={{ padding: '0.58rem 1.15rem', fontSize: '0.84rem', justifyContent: 'center', width: 'auto' }}
                onClick={() => {
                  setPendingView('reports');
                  setShowAuthModal(true);
                }}
                id="pos-locked-admin-btn"
              >
                <ShieldCheck size={14} />
                <span>Admin Portal</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          2. CAFE (KITCHEN / STAFF) VERSION: ROLE & PERMISSION PROTECTED
          ==================================================================== */}
      {activeView === 'kitchen' && canView('kitchen') && (
        <div className="cafe-portal-container">
          {renderPortalHeader()}

          <RestaurantDashboard 
            currentRestaurantId={currentRestaurantId}
            onBackToMenu={
              (activeOutlet.defaultView === 'pos' || !isCafeAuthenticated) && canView('pos')
                ? () => navigateTo('pos')
                : activeOutlet.defaultView !== 'pos'
                  ? () => navigateTo('customer')
                  : null
            }
            backButtonLabel={(activeOutlet.defaultView === 'pos' || !isCafeAuthenticated) && canView('pos') ? 'Take Order' : 'Menu'}
            backButtonTitle={(activeOutlet.defaultView === 'pos' || !isCafeAuthenticated) && canView('pos') ? 'Return to Counter POS' : 'Return to Customer Menu'}
            onOpenReports={canView('reports') ? () => navigateTo('reports') : null}
            soundEnabled={soundEnabled}
            selectedVoice={selectedVoice}
            autoPrintMode={autoPrintMode}
            printStatusMsg={printStatusMsg}
            printErrorMsg={printErrorMsg}
            onSetPrintStatusMsg={setPrintStatusMsg}
            onSetPrintErrorMsg={setPrintErrorMsg}
            onToggleSound={handleToggleSound}
            onVoiceChange={handleVoiceChange}
            onTestBell={handleTestBell}
            onAutoPrintModeChange={handleAutoPrintModeChange}
          />
        </div>
      )}

      {/* ====================================================================
          2B. CAFE COUNTER ORDER TAKING & BILLING (POS)
          ==================================================================== */}
      {activeView === 'pos' && canView('pos') && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <CafeOrderTaking 
            currentRestaurantId={currentRestaurantId}
          />
        </div>
      )}

      {/* ====================================================================
          2B-2. SWIGGY / ZOMATO PETPOOJA-STYLE ONLINE ORDER DASHBOARD (?view=delivery)
          ==================================================================== */}
      {activeView === 'delivery' && canView('delivery') && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <DeliveryOrderTaking
            currentRestaurantId={currentRestaurantId}
          />
        </div>
      )}

      {/* ====================================================================
          2C. COMBINED COUNTER DESK (TAKE ORDER + LIVE KITCHEN VIEW)
          ==================================================================== */}
      {activeView === 'desk' && canView('desk') && (
        <div className="cafe-portal-container desk-portal-container">
          {renderPortalHeader()}

          <div className="desk-split-layout" id="desk-split-layout">
            <section className="desk-pos-pane" aria-label="Take Order Counter POS">
              <CafeOrderTaking
                currentRestaurantId={currentRestaurantId}
                isDeskMode
              />
            </section>

            <section className="desk-kitchen-pane" aria-label="Live Kitchen View">
              <RestaurantDashboard
                currentRestaurantId={currentRestaurantId}
                onBackToMenu={canView('pos') ? () => navigateTo('pos') : null}
                backButtonLabel="POS"
                backButtonTitle="Open Full Counter POS"
                onOpenReports={canView('reports') ? () => navigateTo('reports') : null}
                soundEnabled={soundEnabled}
                selectedVoice={selectedVoice}
                autoPrintMode={autoPrintMode}
                printStatusMsg={printStatusMsg}
                printErrorMsg={printErrorMsg}
                onSetPrintStatusMsg={setPrintStatusMsg}
                onSetPrintErrorMsg={setPrintErrorMsg}
                onToggleSound={handleToggleSound}
                onVoiceChange={handleVoiceChange}
                onTestBell={handleTestBell}
                onAutoPrintModeChange={handleAutoPrintModeChange}
              />
            </section>
          </div>
        </div>
      )}

      {/* ====================================================================
          3. CAFE SALES & ORDERS REPORTS VIEW (VIEW & DOWNLOAD)
          ==================================================================== */}
      {activeView === 'reports' && canView('reports') && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <SalesReport 
            currentRestaurantId={currentRestaurantId}
          />
        </div>
      )}

      {/* ====================================================================
          3B. CAFE DAILY STATEMENT VIEW (?view=statement)
          ==================================================================== */}
      {activeView === 'statement' && canView('statement') && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <StatementPage 
            currentRestaurantId={currentRestaurantId}
            onBackToReports={() => navigateTo(canView('reports') ? 'reports' : 'kitchen')}
          />
        </div>
      )}

      {/* ====================================================================
          3C. CAFE MENU MANAGER VIEW (?view=menu-manager)
          ==================================================================== */}
      {activeView === 'menu-manager' && canView('menu-manager') && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <MenuManager
            currentRestaurantId={currentRestaurantId}
          />
        </div>
      )}

      {/* ====================================================================
          4. CAFE QR CODE STAND VIEW
          ==================================================================== */}
      {activeView === 'qr' && canView('qr') && (
        <div className="cafe-portal-container">
          {renderPortalHeader()}

          <QRGenerator 
            currentRestaurantId={currentRestaurantId}
            onOpenCustomerMenu={() => navigateTo(activeOutlet.defaultView === 'pos' ? 'pos' : 'customer')}
          />
        </div>
      )}

      {/* ====================================================================
          4B. OUTLET VENDOR PROFILE & PASSWORD SETTINGS
          ==================================================================== */}
      {activeView === 'profile' && canView('profile') && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <OutletProfile
            key={currentRestaurantId}
            currentRestaurantId={currentRestaurantId}
            onBackToKitchen={() => navigateTo(canView('kitchen') ? 'kitchen' : 'pos')}
          />
        </div>
      )}

      {/* ====================================================================
          MOBILE APPLICATION SLIDE-OUT MENU DRAWER
          ==================================================================== */}
      {Boolean(currentRole) && activeView !== 'customer' && activeView !== 'master' && isMobileMenuOpen && (
        <div
          className="mobile-app-drawer-backdrop no-print"
          onClick={() => setIsMobileMenuOpen(false)}
          id="mobile-app-drawer-backdrop"
        >
          <aside
            className="mobile-app-drawer"
            onClick={(e) => e.stopPropagation()}
            aria-label="Portal Navigation Drawer"
          >
            <div className="mobile-drawer-head">
              <div className="mobile-drawer-brand">
                {activeOutlet.logoWhite || activeOutlet.logo ? (
                  <img
                    src={activeOutlet.logoWhite || activeOutlet.logo}
                    alt={activeOutlet.name}
                    className="mobile-drawer-logo"
                  />
                ) : (
                  <div className="outlet-monogram-badge" style={{ width: '40px', height: '40px', fontSize: '0.88rem' }}>
                    {activeOutlet.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <h3>{activeOutlet.name.toUpperCase()}</h3>
                  <span>
                    {(PORTAL_VIEW_META[activeView] || PORTAL_VIEW_META.kitchen).subtitle}
                    {' • '}
                    {isMasterAuthenticated ? 'Master' : isCafeAuthenticated ? 'Admin' : 'Cashier'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="mobile-drawer-close-btn"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Close Menu"
                id="mobile-drawer-close-btn"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mobile-drawer-body">
              {(activeView === 'kitchen' || activeView === 'desk') && (
                <div>
                  <div className="mobile-drawer-section-label">KITCHEN CONTROLS</div>
                  <div className="mobile-drawer-list">
                    <button
                      type="button"
                      className="mobile-drawer-item"
                      onClick={handleToggleSound}
                      id="mobile-drawer-sound-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>{soundEnabled ? 'Sound ON' : 'Muted'}</strong>
                          <span>Tap to {soundEnabled ? 'mute alerts' : 'turn sound on'}</span>
                        </div>
                      </div>
                      <span className={`mobile-drawer-badge ${soundEnabled ? 'on' : 'muted'}`}>
                        {soundEnabled ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <div className="mobile-drawer-item mobile-drawer-select-wrap" id="mobile-drawer-voice-box">
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <Mic size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>{currentVoiceObj.shortLabel || currentVoiceObj.label}</strong>
                          <span>Announcement voice & accent</span>
                        </div>
                      </div>
                      <ChevronDown size={15} style={{ opacity: 0.65, flexShrink: 0 }} />
                      <select
                        value={selectedVoice}
                        onChange={handleVoiceChange}
                        className="mobile-drawer-hidden-select"
                        id="mobile-drawer-voice-select"
                        aria-label="Order Announcement Voice"
                      >
                        {VOICE_OPTIONS.map(opt => (
                          <option key={opt.id} value={opt.id} style={{ background: '#1C1917', color: '#FFFFFF' }}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {soundEnabled && (
                      <button
                        type="button"
                        className="mobile-drawer-item"
                        onClick={handleTestBell}
                        id="mobile-drawer-test-bell-btn"
                      >
                        <div className="mobile-drawer-item-left">
                          <span className="mobile-drawer-icon">
                            <Bell size={16} />
                          </span>
                          <div className="mobile-drawer-text">
                            <strong>Test Bell</strong>
                            <span>Preview chime & order voice</span>
                          </div>
                        </div>
                        <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                      </button>
                    )}

                    <div className="mobile-drawer-item mobile-drawer-select-wrap" id="mobile-drawer-autoprint-box">
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          {autoPrintMode === 'ble' ? <Bluetooth size={16} /> : <Printer size={16} />}
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>
                            {autoPrintMode === 'off' && 'Auto-Print: OFF'}
                            {autoPrintMode === 'ble' && 'Auto-Print: BLE'}
                            {autoPrintMode === 'serial' && 'Auto-Print: Serial'}
                          </strong>
                          <span>Automatic bill printing</span>
                        </div>
                      </div>
                      <ChevronDown size={15} style={{ opacity: 0.65, flexShrink: 0 }} />
                      <select
                        value={autoPrintMode}
                        onChange={handleAutoPrintModeChange}
                        className="mobile-drawer-hidden-select"
                        id="mobile-drawer-autoprint-select"
                        aria-label="Automatic Bill Printer Mode"
                      >
                        <option value="off" style={{ background: '#1C1917', color: '#FFFFFF' }}>
                          🖨️ Auto-Print Bill: OFF
                        </option>
                        <option value="ble" style={{ background: '#1C1917', color: '#FFFFFF' }}>
                          📶 Bluetooth BLE (Auto-Print)
                        </option>
                        {typeof navigator !== 'undefined' && !/Android/i.test(navigator.userAgent) && navigator.serial && (
                          <option value="serial" style={{ background: '#1C1917', color: '#FFFFFF' }}>
                            💻 Desktop Serial (Seznik Veer)
                          </option>
                        )}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="mobile-drawer-section-label">PORTAL MENU</div>
                <div className="mobile-drawer-list">
                  {canView('pos') && (
                    <button
                      type="button"
                      className={`mobile-drawer-item ${activeView === 'pos' ? 'active' : ''}`}
                      onClick={() => navigateTo('pos')}
                      id="mobile-drawer-pos-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <ShoppingBag size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Counter POS</strong>
                          <span>Take Order &amp; Billing</span>
                        </div>
                      </div>
                      {activeView === 'pos' ? (
                        <span className="mobile-drawer-badge">ACTIVE</span>
                      ) : (
                        <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                      )}
                    </button>
                  )}

                  {isDeliveryEnabledOutlet(currentRestaurantId) && canView('delivery') && (
                    <button
                      type="button"
                      className={`mobile-drawer-item ${activeView === 'delivery' ? 'active' : ''}`}
                      onClick={() => navigateTo('delivery')}
                      id="mobile-drawer-delivery-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <Bike size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Swiggy / Zomato</strong>
                          <span>Live Order Hub</span>
                        </div>
                      </div>
                      {activeView === 'delivery' ? (
                        <span className="mobile-drawer-badge">ACTIVE</span>
                      ) : (
                        <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                      )}
                    </button>
                  )}

                  {canView('kitchen') && (
                    <button
                      type="button"
                      className={`mobile-drawer-item ${activeView === 'kitchen' ? 'active' : ''}`}
                      onClick={() => navigateTo('kitchen')}
                      id="mobile-drawer-kitchen-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <ChefHat size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Kitchen</strong>
                          <span>Live Kitchen Order Feed</span>
                        </div>
                      </div>
                      {activeView === 'kitchen' ? (
                        <span className="mobile-drawer-badge">ACTIVE</span>
                      ) : (
                        <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                      )}
                    </button>
                  )}

                  {canView('desk') && (
                    <button
                      type="button"
                      className={`mobile-drawer-item ${activeView === 'desk' ? 'active' : ''}`}
                      onClick={() => navigateTo('desk')}
                      id="mobile-drawer-desk-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <Columns2 size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Counter Desk</strong>
                          <span>Split POS &amp; Kitchen View</span>
                        </div>
                      </div>
                      {activeView === 'desk' ? (
                        <span className="mobile-drawer-badge">ACTIVE</span>
                      ) : (
                        <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                      )}
                    </button>
                  )}

                  {canView('reports') && (
                    <button
                      type="button"
                      className={`mobile-drawer-item ${activeView === 'reports' ? 'active' : ''}`}
                      onClick={() => navigateTo('reports')}
                      id="mobile-drawer-reports-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <BarChart3 size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Reports</strong>
                          <span>Sales, Cash &amp; Online Audit</span>
                        </div>
                      </div>
                      {activeView === 'reports' ? (
                        <span className="mobile-drawer-badge">ACTIVE</span>
                      ) : (
                        <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                      )}
                    </button>
                  )}

                  {canView('statement') && (
                    <button
                      type="button"
                      className={`mobile-drawer-item ${activeView === 'statement' ? 'active' : ''}`}
                      onClick={() => navigateTo('statement')}
                      id="mobile-drawer-statement-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <FileText size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Statement</strong>
                          <span>Day-by-Day Sales &amp; Cash/UPI Split</span>
                        </div>
                      </div>
                      {activeView === 'statement' ? (
                        <span className="mobile-drawer-badge">ACTIVE</span>
                      ) : (
                        <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                      )}
                    </button>
                  )}

                  {canView('menu-manager') && (
                    <button
                      type="button"
                      className={`mobile-drawer-item ${activeView === 'menu-manager' ? 'active' : ''}`}
                      onClick={() => navigateTo('menu-manager')}
                      id="mobile-drawer-menu-manager-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <UtensilsCrossed size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Menu Manager</strong>
                          <span>Add, Edit, Pricing, Stock &amp; Photos</span>
                        </div>
                      </div>
                      {activeView === 'menu-manager' ? (
                        <span className="mobile-drawer-badge">ACTIVE</span>
                      ) : (
                        <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                      )}
                    </button>
                  )}

                  {canView('qr') && (
                    <button
                      type="button"
                      className={`mobile-drawer-item ${activeView === 'qr' ? 'active' : ''}`}
                      onClick={() => navigateTo('qr')}
                      id="mobile-drawer-qr-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <QrCode size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>QR Stand</strong>
                          <span>Table &amp; Counter QR Card</span>
                        </div>
                      </div>
                      {activeView === 'qr' ? (
                        <span className="mobile-drawer-badge">ACTIVE</span>
                      ) : (
                        <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                      )}
                    </button>
                  )}

                  {canView('profile') && (
                    <button
                      type="button"
                      className={`mobile-drawer-item ${activeView === 'profile' ? 'active' : ''}`}
                      onClick={() => navigateTo('profile')}
                      id="mobile-drawer-profile-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <Store size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Profile</strong>
                          <span>Details, Logo &amp; Change PINs</span>
                        </div>
                      </div>
                      {activeView === 'profile' ? (
                        <span className="mobile-drawer-badge">ACTIVE</span>
                      ) : (
                        <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                      )}
                    </button>
                  )}

                  {activeOutlet.defaultView !== 'pos' && isCafeAuthenticated && (
                    <button
                      type="button"
                      className="mobile-drawer-item"
                      onClick={() => navigateTo('customer')}
                      id="mobile-drawer-menu-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <Smartphone size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Menu</strong>
                          <span>Open Customer Food Menu</span>
                        </div>
                      </div>
                      <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                    </button>
                  )}

                  {!isCafeAuthenticated && !isMasterAuthenticated && (
                    <button
                      type="button"
                      className="mobile-drawer-item"
                      onClick={() => navigateTo('reports')}
                      id="mobile-drawer-admin-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <ShieldCheck size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Admin Portal</strong>
                          <span>Unlock Reports, Menu &amp; Profile</span>
                        </div>
                      </div>
                      <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                    </button>
                  )}

                  {canPromptAndroidOrPwaInstall && (
                    <button
                      type="button"
                      className="mobile-drawer-item"
                      onClick={async () => {
                        setIsMobileMenuOpen(false);
                        const res = await triggerInstall();
                        if (res?.message && typeof window !== 'undefined') {
                          window.alert(res.message);
                        }
                      }}
                      id="mobile-drawer-install-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <Download size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Install {activeOutlet.name} App</strong>
                          <span>Add Android Home Screen icon</span>
                        </div>
                      </div>
                      <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="mobile-drawer-item"
                    disabled={isSyncingApp}
                    onClick={async () => {
                      if (isSyncingApp) return;
                      setIsSyncingApp(true);
                      setIsMobileMenuOpen(false);
                      try {
                        await syncAppAndCloudData();
                      } finally {
                        setIsSyncingApp(false);
                      }
                    }}
                    id="mobile-drawer-sync-app-btn"
                  >
                    <div className="mobile-drawer-item-left">
                      <span className="mobile-drawer-icon">
                        <RefreshCw size={16} className={isSyncingApp ? 'spin-icon' : ''} />
                      </span>
                      <div className="mobile-drawer-text">
                        <strong>{isSyncingApp ? 'Syncing...' : 'Sync'}</strong>
                        <span>Update app, orders &amp; menus</span>
                      </div>
                    </div>
                    <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                  </button>

                  {isMasterAuthenticated && (
                    <button
                      type="button"
                      className="mobile-drawer-item"
                      onClick={() => navigateTo('master')}
                      id="mobile-drawer-master-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <Building2 size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>{companyConfig.companyName} Master</strong>
                          <span>Switch outlets &amp; all reports</span>
                        </div>
                      </div>
                      <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mobile-drawer-footer">
              <button
                type="button"
                className="mobile-drawer-item danger"
                onClick={handleLockCafe}
                id="mobile-drawer-lock-btn"
              >
                <div className="mobile-drawer-item-left">
                  <span className="mobile-drawer-icon">
                    <Lock size={16} />
                  </span>
                  <div className="mobile-drawer-text">
                    <strong>Lock Portal</strong>
                    <span>Exit staff view & require PIN</span>
                  </div>
                </div>
                <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ====================================================================
          4. OUTLET STAFF PIN & MASTER PASSWORD AUTHENTICATION MODALS
          ==================================================================== */}
      {(() => {
        const targetViewForModal = pendingView || (activeOutlet.defaultView === 'pos' ? 'pos' : 'kitchen');
        const cashierAllowed = canRoleAccessView(activeOutlet, 'cashier', targetViewForModal);
        const adminAllowed = canRoleAccessView(activeOutlet, 'admin', targetViewForModal);
        const acceptedPins = [
          ...(adminAllowed ? [{ pin: String(activeOutlet.staffPin), role: 'admin' }] : []),
          ...(cashierAllowed ? [{ pin: String(activeOutlet.takeOrderPin || DEFAULT_TAKE_ORDER_PIN), role: 'cashier' }] : [])
        ];
        return (
          <StaffAuthModal 
            isOpen={showAuthModal}
            expectedPin={cashierAllowed ? (activeOutlet.takeOrderPin || DEFAULT_TAKE_ORDER_PIN) : activeOutlet.staffPin}
            acceptedPins={acceptedPins}
            title={
              !cashierAllowed
                ? 'Admin Access Required'
                : targetViewForModal === 'desk'
                  ? 'Counter Desk Access'
                  : targetViewForModal === 'pos'
                    ? 'Cashier / Admin Access'
                    : 'Kitchen & Staff Access'
            }
            subtitle={
              !cashierAllowed
                ? `${activeOutlet.name} • Enter Admin PIN`
                : targetViewForModal === 'pos'
                  ? `${activeOutlet.name} • Enter Cashier or Admin PIN`
                  : `${activeOutlet.name} • Staff Portal`
            }
            submitLabel={targetViewForModal === 'pos' ? 'Open Counter POS' : 'Unlock Portal'}
            cancelLabel={isPosAuthenticated && !isCafeAuthenticated ? 'Return to Counter POS' : activeOutlet.defaultView === 'pos' ? 'Close Keypad' : 'Return to Menu'}
            onSuccess={handleAuthSuccess}
            onCancel={handleAuthCancel}
          />
        );
      })()}

      <MasterAuthModal
        isOpen={showMasterAuthModal}
        companyName={companyConfig.companyName}
        companyLogo={companyConfig.companyLogo}
        expectedPassword={companyConfig.masterPassword}
        onSuccess={handleMasterAuthSuccess}
        onCancel={() => {
          setShowMasterAuthModal(false);
          if (activeView === 'master' && !isMasterHubHost()) {
            setActiveView('customer');
          }
        }}
      />
    </div>
  );
}
