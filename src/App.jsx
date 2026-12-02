import React, { useState, useEffect } from 'react';
import CustomerMenu from './components/CustomerMenu';
import RestaurantDashboard from './components/RestaurantDashboard';
import QRGenerator from './components/QRGenerator';
import StaffAuthModal from './components/StaffAuthModal';
import SalesReport from './components/SalesReport';
import StatementPage from './components/StatementPage';
import MenuManager from './components/MenuManager';
import CafeOrderTaking from './components/CafeOrderTaking';
import MasterDashboard from './components/MasterDashboard';
import MasterAuthModal from './components/MasterAuthModal';
import OutletProfile from './components/OutletProfile';
import {
  syncOrdersFromCloud, playNewOrderAlert, unlockAudio, playChime,
  VOICE_OPTIONS, getVoicePreference, setVoicePreference, speakNewOrder
} from './services/orderService';
import {
  connectPersistentBlePrinter, disconnectPersistentBlePrinter,
  reconnectSavedBlePrinter, connectPersistentSerialPrinter
} from './services/thermalPrinterService';
import {
  PRIMARY_OUTLET,
  getCompanyConfig,
  getOutlets,
  getOutletById,
  subscribeToCompanyAndOutlets
} from './services/outletService';
import {
  ChefHat, QrCode, Smartphone, Lock, BarChart3, FileText, UtensilsCrossed,
  Menu, X, RefreshCw, ChevronRight, Building2,
  Volume2, VolumeX, Bell, Mic, Printer, Bluetooth, ChevronDown, Download, Store
} from 'lucide-react';
import { usePwaInstall } from './hooks/usePwaInstall';
import { syncAppAndCloudData } from './utils/appSync';

const AUTH_STORAGE_KEY = 'coc_cafe_authenticated_v1';
const MASTER_AUTH_STORAGE_KEY = 'coc_master_authenticated_v1';
const AUTO_PRINT_MODE_KEY = 'coc_auto_print_bill_mode_v1';
const DEFAULT_TAKE_ORDER_PIN = '3752';

const getOutletAuthStorageKey = (outletId) =>
  outletId === PRIMARY_OUTLET.id ? AUTH_STORAGE_KEY : `coc_cafe_authenticated_v1_${outletId}`;

const getPosAuthStorageKey = (outletId) =>
  `coc_pos_authenticated_v1_${outletId}`;

const isOutletAuthStored = (outletId) => {
  if (typeof window === 'undefined') return false;
  return (
    sessionStorage.getItem(MASTER_AUTH_STORAGE_KEY) === 'true' ||
    sessionStorage.getItem(getOutletAuthStorageKey(outletId)) === 'true'
  );
};

const isPosAuthStored = (outletId) => {
  if (typeof window === 'undefined') return false;
  return (
    isOutletAuthStored(outletId) ||
    sessionStorage.getItem(getPosAuthStorageKey(outletId)) === 'true'
  );
};

const isMasterHubHost = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.startsWith('myfoodcart-') || host.startsWith('hoas-');
};

const isStaffRouteTarget = (viewParam, path) => Boolean(
  viewParam === 'pos' || viewParam === 'counter' || viewParam === 'billing' || path.includes('/pos') ||
  viewParam === 'kitchen' || viewParam === 'dashboard' || path.includes('/kitchen') || path.includes('/admin') ||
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

const createMonogramFavicon = (name = 'MC') => {
  const letters = String(name || 'MC').slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#231E1B"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#D4B886" font-family="sans-serif" font-size="26" font-weight="800">${letters}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const PORTAL_VIEW_META = {
  kitchen: { subtitle: 'Kitchen Dashboard' },
  pos: { subtitle: 'Counter POS • Order Taking & Billing' },
  reports: { subtitle: 'Sales, Revenue & Orders Audit Report' },
  statement: { subtitle: 'Daily Settlement & Sales Statement' },
  'menu-manager': { subtitle: 'Menu Manager • Items, Pricing & Photos' },
  qr: { subtitle: 'Official QR Code Stand' },
  profile: { subtitle: 'Outlet Profile & Password Settings' }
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
  const { canShowInstall, triggerInstall } = usePwaInstall();
  const [isSyncingApp, setIsSyncingApp] = useState(false);

  const [activeView, setActiveView] = useState(() => {
    if (typeof window === 'undefined') return 'customer';
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') || params.get('mode');
    const path = window.location.pathname.toLowerCase();
    const isAuth = isOutletAuthStored(getRequestedOutletIdFromUrl());
    const isPosAuth = isPosAuthStored(getRequestedOutletIdFromUrl());

    if (isMasterRouteTarget()) {
      return 'master';
    }
    if ((viewParam === 'pos' || viewParam === 'counter' || viewParam === 'billing' || path.includes('/pos')) && (isAuth || isPosAuth)) {
      return 'pos';
    }
    if ((viewParam === 'kitchen' || viewParam === 'dashboard' || path.includes('/kitchen') || path.includes('/admin')) && isAuth) {
      return 'kitchen';
    }
    if ((viewParam === 'menu-manager' || path.includes('/menu-manager')) && isAuth) {
      return 'menu-manager';
    }
    if ((viewParam === 'statement' || path.includes('/statement')) && isAuth) {
      return 'statement';
    }
    if ((viewParam === 'reports' || viewParam === 'analytics' || path.includes('/reports')) && isAuth) {
      return 'reports';
    }
    if ((viewParam === 'qr' || path.includes('/qr')) && isAuth) {
      return 'qr';
    }
    if ((viewParam === 'profile' || path.includes('/profile')) && isAuth) {
      return 'profile';
    }
    return 'customer';
  });

  const [showAuthModal, setShowAuthModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') || params.get('mode');
    const path = window.location.pathname.toLowerCase();
    const isAuth = isOutletAuthStored(getRequestedOutletIdFromUrl());
    const isPosAuth = isPosAuthStored(getRequestedOutletIdFromUrl());
    const isPosTarget = viewParam === 'pos' || viewParam === 'counter' || viewParam === 'billing' || path.includes('/pos');
    const isCafeTarget = viewParam === 'kitchen' || viewParam === 'dashboard' || 
                         viewParam === 'reports' || viewParam === 'analytics' ||
                         viewParam === 'statement' || path.includes('/statement') ||
                         viewParam === 'menu-manager' || path.includes('/menu-manager') ||
                         path.includes('/kitchen') || path.includes('/admin') ||
                         viewParam === 'qr' || path.includes('/qr') || path.includes('/reports') ||
                         viewParam === 'profile' || path.includes('/profile');
    return (isPosTarget && !isPosAuth && !isAuth) || (isCafeTarget && !isAuth);
  });

  const [pendingView, setPendingView] = useState(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') || params.get('mode');
    const path = window.location.pathname.toLowerCase();
    const isAuth = isOutletAuthStored(getRequestedOutletIdFromUrl());
    const isPosAuth = isPosAuthStored(getRequestedOutletIdFromUrl());
    if (!isAuth && !isPosAuth && (viewParam === 'pos' || viewParam === 'counter' || viewParam === 'billing' || path.includes('/pos'))) {
      return 'pos';
    }
    if (!isAuth) {
      if (viewParam === 'kitchen' || viewParam === 'dashboard' || path.includes('/kitchen') || path.includes('/admin')) return 'kitchen';
      if (viewParam === 'menu-manager' || path.includes('/menu-manager')) return 'menu-manager';
      if (viewParam === 'statement' || path.includes('/statement')) return 'statement';
      if (viewParam === 'reports' || viewParam === 'analytics' || path.includes('/reports')) return 'reports';
      if (viewParam === 'qr' || path.includes('/qr')) return 'qr';
      if (viewParam === 'profile' || path.includes('/profile')) return 'profile';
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

  const activeOutlet = outlets.find(o => o.id === currentRestaurantId) || getOutletById(currentRestaurantId);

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
      } else {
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
      document.title = `${companyConfig.companyName} • Master Flow`;
      return;
    }
    if (activeView === 'customer') {
      document.title = `${activeOutlet.name}${activeOutlet.tagline ? ` • ${activeOutlet.tagline}` : ''}`;
      return;
    }
    const meta = PORTAL_VIEW_META[activeView];
    document.title = `${activeOutlet.name} | ${meta ? meta.subtitle : 'Menu'}`;
  }, [activeView, activeOutlet.id, activeOutlet.name, activeOutlet.tagline, activeOutlet.logo, companyConfig.companyName, companyConfig.companyLogo, showMasterAuthModal, isMasterAuthenticated]);

  // Listen to browser navigation popstate
  useEffect(() => {
    const handleUrlChange = () => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const viewParam = params.get('view') || params.get('mode');
      const path = window.location.pathname.toLowerCase();
      const targetOutletId = getRequestedOutletIdFromUrl();
      setCurrentRestaurantId(targetOutletId);

      const isMasterAuth = sessionStorage.getItem(MASTER_AUTH_STORAGE_KEY) === 'true';
      const isAuth = isOutletAuthStored(targetOutletId);
      const isPosAuth = isPosAuthStored(targetOutletId);
      setIsMasterAuthenticated(isMasterAuth);
      setIsCafeAuthenticated(isAuth);
      setIsPosAuthenticated(isPosAuth);

      if (isMasterRouteTarget()) {
        setActiveView('master');
        if (!isMasterAuth) {
          setShowMasterAuthModal(true);
        }
      } else if (viewParam === 'pos' || viewParam === 'counter' || viewParam === 'billing' || path.includes('/pos')) {
        if (isAuth || isPosAuth) {
          setActiveView('pos');
        } else {
          setPendingView('pos');
          setShowAuthModal(true);
        }
      } else if (viewParam === 'kitchen' || viewParam === 'dashboard' || path.includes('/kitchen') || path.includes('/admin')) {
        if (isAuth) {
          setActiveView('kitchen');
        } else {
          setPendingView('kitchen');
          setShowAuthModal(true);
        }
      } else if (viewParam === 'menu-manager' || path.includes('/menu-manager')) {
        if (isAuth) {
          setActiveView('menu-manager');
        } else {
          setPendingView('menu-manager');
          setShowAuthModal(true);
        }
      } else if (viewParam === 'statement' || path.includes('/statement')) {
        if (isAuth) {
          setActiveView('statement');
        } else {
          setPendingView('statement');
          setShowAuthModal(true);
        }
      } else if (viewParam === 'reports' || viewParam === 'analytics' || path.includes('/reports')) {
        if (isAuth) {
          setActiveView('reports');
        } else {
          setPendingView('reports');
          setShowAuthModal(true);
        }
      } else if (viewParam === 'qr' || path.includes('/qr')) {
        if (isAuth) {
          setActiveView('qr');
        } else {
          setPendingView('qr');
          setShowAuthModal(true);
        }
      } else {
        setActiveView('customer');
      }
    };

    window.addEventListener('popstate', handleUrlChange);
    return () => window.removeEventListener('popstate', handleUrlChange);
  }, []);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDrawerSyncing, setIsDrawerSyncing] = useState(false);
  const [drawerSyncDone, setDrawerSyncDone] = useState(false);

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

  const navigateTo = (view, overrideOutletId = null) => {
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

    const nextAuth = isMasterAuthenticated || isOutletAuthStored(targetOutletId);
    const nextPosAuth = nextAuth || isPosAuthStored(targetOutletId);
    setIsCafeAuthenticated(nextAuth);
    setIsPosAuthenticated(nextPosAuth);

    if (view === 'pos') {
      if (!nextPosAuth) {
        setPendingView('pos');
        setShowAuthModal(true);
        return;
      }
    } else if (view === 'kitchen' || view === 'qr' || view === 'reports' || view === 'statement' || view === 'menu-manager' || view === 'profile') {
      if (!nextAuth) {
        setPendingView(view);
        setShowAuthModal(true);
        return;
      }
    }

    setActiveView(view);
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
      if (view === 'customer') {
        url.searchParams.delete('view');
        url.searchParams.delete('mode');
      } else {
        url.searchParams.set('view', view);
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

  const handleMobileDrawerSync = async () => {
    if (isDrawerSyncing) return;
    setIsDrawerSyncing(true);
    setDrawerSyncDone(false);
    await syncOrdersFromCloud(currentRestaurantId);
    setTimeout(() => {
      setIsDrawerSyncing(false);
      setDrawerSyncDone(true);
      setTimeout(() => setDrawerSyncDone(false), 1800);
    }, 500);
  };

  const handleAuthSuccess = () => {
    const target = pendingView || 'kitchen';
    if (target === 'pos') {
      setIsPosAuthenticated(true);
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(getPosAuthStorageKey(currentRestaurantId), 'true');
      }
    } else {
      setIsCafeAuthenticated(true);
      setIsPosAuthenticated(true);
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(getOutletAuthStorageKey(currentRestaurantId), 'true');
      }
    }
    setShowAuthModal(false);
    setPendingView(null);
    navigateTo(target);
  };

  const handleAuthCancel = () => {
    setShowAuthModal(false);
    setPendingView(null);
    // If was on kitchen or qr without auth, go back to customer menu
    if (activeView !== 'customer' && !isCafeAuthenticated && !(activeView === 'pos' && isPosAuthenticated)) {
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
    setIsMobileMenuOpen(false);
    setIsCafeAuthenticated(false);
    setIsPosAuthenticated(false);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(getOutletAuthStorageKey(currentRestaurantId));
      sessionStorage.removeItem(getPosAuthStorageKey(currentRestaurantId));
      sessionStorage.removeItem(MASTER_AUTH_STORAGE_KEY);
    }
    setIsMasterAuthenticated(false);
    navigateTo('customer');
  };

  const renderDesktopNavButtons = () => {
    if (activeView === 'kitchen') {
      return (
        <>
          <button
            className="btn-admin-nav"
            onClick={() => navigateTo('qr')}
            title="View table & counter QR stand"
          >
            <QrCode size={14} />
            <span>QR Stand</span>
          </button>
          <button
            className="btn-admin-nav"
            onClick={() => navigateTo('profile')}
            title="Outlet Profile & Password Settings"
          >
            <Store size={14} />
            <span>Profile</span>
          </button>
          <button
            className="btn-admin-nav lock-btn"
            onClick={handleLockCafe}
            title="Lock Kitchen Dashboard"
          >
            <Lock size={13} />
            <span>Lock</span>
          </button>
        </>
      );
    }

    if (activeView === 'pos') {
      return (
        <>
          {isCafeAuthenticated ? (
            <>
              <button
                className="btn-admin-nav"
                onClick={() => navigateTo('kitchen')}
                title="Live Kitchen Feed"
              >
                <ChefHat size={14} />
                <span>Kitchen</span>
              </button>
              <button
                className="btn-admin-nav"
                onClick={() => navigateTo('reports')}
                title="Sales Reports"
              >
                <BarChart3 size={14} />
                <span>Reports</span>
              </button>
              <button
                className="btn-admin-nav"
                onClick={() => navigateTo('qr')}
                title="View QR Stand"
              >
                <QrCode size={14} />
                <span>QR Stand</span>
              </button>
            </>
          ) : (
            <button
              className="btn-admin-nav primary"
              onClick={() => navigateTo('customer')}
              title="Back to Customer Menu"
            >
              <Smartphone size={14} />
              <span>Menu</span>
            </button>
          )}
          <button
            className="btn-admin-nav lock-btn"
            onClick={handleLockCafe}
            title="Lock Counter POS"
          >
            <Lock size={13} />
            <span>Lock</span>
          </button>
        </>
      );
    }

    if (activeView === 'reports' || activeView === 'statement' || activeView === 'menu-manager' || activeView === 'profile') {
      return (
        <>
          <button
            className="btn-admin-nav"
            onClick={() => navigateTo('kitchen')}
            title="Live Kitchen Feed"
          >
            <ChefHat size={14} />
            <span>Kitchen</span>
          </button>
          {activeView !== 'reports' && (
            <button
              className="btn-admin-nav"
              onClick={() => navigateTo('reports')}
              title="Sales & Audit Reports"
            >
              <BarChart3 size={14} />
              <span>Reports</span>
            </button>
          )}
          {activeView === 'reports' && (
            <button
              className="btn-admin-nav"
              onClick={() => navigateTo('statement')}
              title="Daily Statement"
            >
              <FileText size={14} />
              <span>Statement</span>
            </button>
          )}
          {activeView !== 'menu-manager' && (
            <button
              className="btn-admin-nav"
              onClick={() => navigateTo('menu-manager')}
              title="Add, Edit & Price Menu Dishes"
            >
              <UtensilsCrossed size={14} />
              <span>Menu Manager</span>
            </button>
          )}
          {activeView !== 'profile' && (
            <button
              className="btn-admin-nav"
              onClick={() => navigateTo('profile')}
              title="Outlet Profile & Password Settings"
            >
              <Store size={14} />
              <span>Profile</span>
            </button>
          )}
          <button
            className="btn-admin-nav"
            onClick={() => navigateTo('qr')}
            title="View QR Stand"
          >
            <QrCode size={14} />
            <span>QR Stand</span>
          </button>
          <button
            className="btn-admin-nav lock-btn"
            onClick={handleLockCafe}
            title="Lock Cafe Portal"
          >
            <Lock size={13} />
            <span>Lock</span>
          </button>
        </>
      );
    }

    return (
      <>
        <button
          className="btn-admin-nav"
          onClick={() => navigateTo('kitchen')}
        >
          <ChefHat size={14} />
          <span>Kitchen</span>
        </button>
        <button
          className="btn-admin-nav"
          onClick={() => navigateTo('reports')}
          title="View & Download Reports"
        >
          <BarChart3 size={14} />
          <span>Reports</span>
        </button>
        <button
          className="btn-admin-nav primary"
          onClick={() => navigateTo('customer')}
        >
          <Smartphone size={14} />
          <span>Menu</span>
        </button>
        <button
          className="btn-admin-nav lock-btn"
          onClick={handleLockCafe}
          title="Lock Dashboard"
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
          {canShowInstall && (
            <button
              type="button"
              className="btn-admin-nav"
              onClick={async () => {
                const res = await triggerInstall();
                if (res?.message) window.alert(res.message);
              }}
              title={`Install ${activeOutlet.name} Mobile App`}
              id="nav-install-app-btn"
            >
              <Download size={14} />
              <span>Install App</span>
            </button>
          )}
        </div>

        {/* Mobile App 3-Line Menu Trigger */}
        <button
          type="button"
          className="mobile-menu-toggle-btn"
          onClick={() => setIsMobileMenuOpen(true)}
          aria-label="Open Navigation Menu"
          id="mobile-app-menu-btn"
        >
          <Menu size={20} />
        </button>
      </header>
    );
  };

  return (
    <div className={activeView === 'customer' && !(showMasterAuthModal && !isMasterAuthenticated) ? 'app-wrapper' : 'cafe-wrapper'}>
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
          1. CUSTOMER (USER) VERSION: ZERO KITCHEN BUTTONS AT TOP
          ==================================================================== */}
      {activeView === 'customer' && !(showMasterAuthModal && !isMasterAuthenticated) && (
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
          2. CAFE (KITCHEN / STAFF) VERSION: PASSWORD PROTECTED
          ==================================================================== */}
      {activeView === 'kitchen' && isCafeAuthenticated && (
        <div className="cafe-portal-container">
          {renderPortalHeader()}

          <RestaurantDashboard 
            currentRestaurantId={currentRestaurantId}
            onBackToMenu={() => navigateTo('customer')}
            onOpenReports={() => navigateTo('reports')}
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
      {activeView === 'pos' && (isCafeAuthenticated || isPosAuthenticated) && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <CafeOrderTaking 
            currentRestaurantId={currentRestaurantId}
          />
        </div>
      )}

      {/* ====================================================================
          3. CAFE SALES & ORDERS REPORTS VIEW (VIEW & DOWNLOAD)
          ==================================================================== */}
      {activeView === 'reports' && isCafeAuthenticated && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <SalesReport 
            currentRestaurantId={currentRestaurantId}
            onBackToKitchen={() => navigateTo('kitchen')}
            onBackToMenu={() => navigateTo('customer')}
            onOpenStatement={() => navigateTo('statement')}
          />
        </div>
      )}

      {/* ====================================================================
          3B. CAFE DAILY STATEMENT VIEW (?view=statement)
          ==================================================================== */}
      {activeView === 'statement' && isCafeAuthenticated && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <StatementPage 
            currentRestaurantId={currentRestaurantId}
            onBackToReports={() => navigateTo('reports')}
          />
        </div>
      )}

      {/* ====================================================================
          3C. CAFE MENU MANAGER VIEW (?view=menu-manager)
          ==================================================================== */}
      {activeView === 'menu-manager' && isCafeAuthenticated && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <MenuManager 
            currentRestaurantId={currentRestaurantId}
            onBackToKitchen={() => navigateTo('kitchen')}
          />
        </div>
      )}

      {/* ====================================================================
          4. CAFE QR CODE STAND VIEW
          ==================================================================== */}
      {activeView === 'qr' && isCafeAuthenticated && (
        <div className="cafe-portal-container">
          {renderPortalHeader()}

          <QRGenerator 
            currentRestaurantId={currentRestaurantId}
            onOpenCustomerMenu={() => navigateTo('customer')}
          />
        </div>
      )}

      {/* ====================================================================
          4B. OUTLET VENDOR PROFILE & PASSWORD SETTINGS
          ==================================================================== */}
      {activeView === 'profile' && isCafeAuthenticated && (
        <div className="cafe-portal-container reports-container">
          {renderPortalHeader()}

          <OutletProfile
            key={currentRestaurantId}
            currentRestaurantId={currentRestaurantId}
            onBackToKitchen={() => navigateTo('kitchen')}
          />
        </div>
      )}

      {/* ====================================================================
          MOBILE APPLICATION SLIDE-OUT MENU DRAWER
          ==================================================================== */}
      {(isCafeAuthenticated || (activeView === 'pos' && isPosAuthenticated)) && activeView !== 'customer' && activeView !== 'master' && isMobileMenuOpen && (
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
                  <span>{(PORTAL_VIEW_META[activeView] || PORTAL_VIEW_META.kitchen).subtitle}</span>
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
              {activeView === 'kitchen' && (
                <div>
                  <div className="mobile-drawer-section-label">KITCHEN CONTROLS</div>
                  <div className="mobile-drawer-list">
                    <button
                      type="button"
                      className={`mobile-drawer-item ${drawerSyncDone ? 'sync-done' : ''}`}
                      onClick={handleMobileDrawerSync}
                      id="mobile-drawer-sync-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <RefreshCw size={16} className={isDrawerSyncing ? 'spin-icon' : ''} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>{isDrawerSyncing ? 'Syncing Orders...' : drawerSyncDone ? 'Orders Synced' : 'Sync'}</strong>
                          <span>Refresh live cloud order stream</span>
                        </div>
                      </div>
                      <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                    </button>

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
                          <span>Automatic 58mm bill printing</span>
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
                  {isCafeAuthenticated && (
                    <>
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
                            <span>Sales, Cash & Online Audit</span>
                          </div>
                        </div>
                        {activeView === 'reports' ? (
                          <span className="mobile-drawer-badge">ACTIVE</span>
                        ) : (
                          <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                        )}
                      </button>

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
                            <span>Day-by-Day Sales & Cash/UPI Split</span>
                          </div>
                        </div>
                        {activeView === 'statement' ? (
                          <span className="mobile-drawer-badge">ACTIVE</span>
                        ) : (
                          <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                        )}
                      </button>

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
                            <span>Add, Edit, Pricing, Stock & Photos</span>
                          </div>
                        </div>
                        {activeView === 'menu-manager' ? (
                          <span className="mobile-drawer-badge">ACTIVE</span>
                        ) : (
                          <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                        )}
                      </button>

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
                            <span>Table & Counter QR Card</span>
                          </div>
                        </div>
                        {activeView === 'qr' ? (
                          <span className="mobile-drawer-badge">ACTIVE</span>
                        ) : (
                          <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                        )}
                      </button>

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
                    </>
                  )}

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

                  {canShowInstall && (
                    <button
                      type="button"
                      className="mobile-drawer-item"
                      onClick={async () => {
                        setIsMobileMenuOpen(false);
                        const res = await triggerInstall();
                        if (res?.message) window.alert(res.message);
                      }}
                      id="mobile-drawer-install-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <Download size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Install Mobile App</strong>
                          <span>Add {activeOutlet.name} to Home Screen</span>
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
                      await syncAppAndCloudData();
                    }}
                    id="mobile-drawer-sync-app-btn"
                  >
                    <div className="mobile-drawer-item-left">
                      <span className="mobile-drawer-icon">
                        <RefreshCw size={16} className={isSyncingApp ? 'spin-icon' : ''} />
                      </span>
                      <div className="mobile-drawer-text">
                        <strong>{isSyncingApp ? 'Updating App...' : 'Sync'}</strong>
                        <span>Update app to latest changes</span>
                      </div>
                    </div>
                    <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                  </button>

                  {isMasterAuthenticated && (
                    <button
                      type="button"
                      className="mobile-drawer-item highlight"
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
      <StaffAuthModal 
        isOpen={showAuthModal}
        expectedPin={pendingView === 'pos' ? (activeOutlet.takeOrderPin || DEFAULT_TAKE_ORDER_PIN) : activeOutlet.staffPin}
        title={pendingView === 'pos' ? 'Take Order Access' : 'Kitchen & Staff Access'}
        subtitle={pendingView === 'pos' ? `${activeOutlet.name} • Counter POS (4-Digit PIN)` : `${activeOutlet.name} • Staff Portal`}
        onSuccess={handleAuthSuccess}
        onCancel={handleAuthCancel}
      />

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
