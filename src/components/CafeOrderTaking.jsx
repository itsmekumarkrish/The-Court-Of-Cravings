import React, { useState, useMemo, useEffect, useRef } from 'react';
import { placeOrder, subscribeToPendingOfflineSync } from '../services/orderService';
import { getOutlets, getOutletById, canRoleAccessView, subscribeToCompanyAndOutlets } from '../services/outletService';
import {
  isDeliveryEnabledOutlet,
  getLocalDeliveryOrders,
  readStoredDeliveryAutoPrint,
  setStoredDeliveryAutoPrint,
  claimDeliveryOrderAutoPrint,
  playDeliveryBellSound,
  subscribeToLocalDelivery
} from '../services/deliverySandboxService';
import {
  getMenuOverrides,
  subscribeToMenuOverrides,
  getEffectiveMenu,
  splitCategoriesIntoRows
} from '../services/menuService';
import {
  printOrderAutomatically,
  checkWindowsBridgeHealth,
  printViaWindowsBridge,
  scanWindowsBridgeLanPrinters,
  testWindowsBridgeLanIp,
  getSavedEpsonLanIp,
  setSavedEpsonLanIp,
  normalizeLanIpInput,
  getLanRasterMode,
  setLanRasterMode,
  connectPersistentBlePrinter,
  reconnectSavedBlePrinter,
  disconnectPersistentBlePrinter,
  isPersistentBleConnected,
  isWebUsbSupported,
  connectPersistentUsbPrinter,
  reconnectSavedUsbPrinter,
  disconnectPersistentUsbPrinter,
  isPersistentUsbConnected,
  getPersistentUsbLabel,
  getTransparentPrintLogoDataUrl,
  isWindowsDesktopApp,
  getPrinterPaperWidth,
  setPrinterPaperWidth,
  getSavedWindowsPrinter,
  setSavedWindowsPrinter,
  listWindowsThermalPrinters
} from '../services/thermalPrinterService';
import ReceiptModal from './ReceiptModal';
import StaffAuthModal from './StaffAuthModal';
import CategoryIcon from './CategoryIcon';
import MenuDishCard from './MenuDishCard';
import MenuViewToggle from './MenuViewToggle';
import MenuLanguageToggle from './MenuLanguageToggle';
import {
  useMenuLanguage,
  isKannadaSupportedOutlet,
  getMenuUi,
  getLocalizedCategoryLabel,
  getLocalizedDishName,
  matchesDishSearch
} from '../utils/menuLanguage';
import {
  Search, X, Banknote, Smartphone,
  Bluetooth, CheckCircle2, AlertCircle, Loader2, Trash2, Printer, Building2, Lock, Unlock,
  Minus, Plus, Usb, RefreshCw, Download, Bike
} from 'lucide-react';

const HD_AUTH_STORAGE_KEY = 'coc_hd_authenticated_v1';
const POS_VIEW_MODE_KEY = 'coc_pos_menu_view_v1';
const HD_PIN = '3752';
const PRINTER_IP_PIN = '1996';
const PARCEL_UNIT_CHARGE = 5;
const POS_GRID_CLASS = {
  grid: 'grid-mode',
  'grid-6': 'grid-6-mode',
  'grid-8': 'grid-8-mode'
};

const getPosAutoPrintStorageKey = (outletId) => `coc_pos_autoprint_v1_${outletId}`;

const readStoredAutoPrint = (outletId) => {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(getPosAutoPrintStorageKey(outletId)) === 'true';
};

export default function CafeOrderTaking({
  currentRestaurantId = 'court-diyanvi',
  isDeskMode = false
}) {
  const [menuOverrides, setMenuOverrides] = useState(() => getMenuOverrides());
  const [outlets, setOutlets] = useState(() => getOutlets({ includeInactive: true }));
  const [isHdAuthenticated, setIsHdAuthenticated] = useState(() => {
    return typeof window !== 'undefined' ? sessionStorage.getItem(HD_AUTH_STORAGE_KEY) === 'true' : false;
  });
  const [isHdMode, setIsHdMode] = useState(false);
  const [showHdAuthModal, setShowHdAuthModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedHdCategory, setSelectedHdCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window === 'undefined') return 'list';
    const stored = localStorage.getItem(POS_VIEW_MODE_KEY);
    return Object.hasOwn(POS_GRID_CLASS, stored) ? stored : 'list';
  });
  const [isMobileViewport, setIsMobileViewport] = useState(() => (
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 680px)').matches : false
  ));
  const effectiveViewMode = isMobileViewport && viewMode === 'grid-8' ? 'grid' : viewMode;
  const handleSetViewMode = (mode) => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem(POS_VIEW_MODE_KEY, mode);
    }
  };
  const [preferredMenuLang] = useMenuLanguage();
  const [cart, setCart] = useState({});
  const [orderNotes, setOrderNotes] = useState('');
  const [parcelCount, setParcelCount] = useState(0);
  const [discountType, setDiscountType] = useState('flat'); // 'flat' | 'percent'
  const [discountInput, setDiscountInput] = useState('');

  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [billedOrder, setBilledOrder] = useState(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printStatus, setPrintStatus] = useState('');
  const [printError, setPrintError] = useState('');
  const [printSuccess, setPrintSuccess] = useState(false);
  const [didPrintReceipt, setDidPrintReceipt] = useState(false);
  const [receiptPreviewOrder, setReceiptPreviewOrder] = useState(null);
  const [bleReady, setBleReady] = useState(() => isPersistentBleConnected());
  const [usbReady, setUsbReady] = useState(() => isPersistentUsbConnected());
  const [usbLabel, setUsbLabel] = useState(() => (isPersistentUsbConnected() ? getPersistentUsbLabel() : ''));
  const [bridgePrinterName, setBridgePrinterName] = useState('');
  const [lanIpInput, setLanIpInput] = useState(() => getSavedEpsonLanIp(currentRestaurantId));
  const [savedLanIp, setSavedLanIp] = useState(() => getSavedEpsonLanIp(currentRestaurantId));
  const [showEpsonSetupModal, setShowEpsonSetupModal] = useState(false);
  const [bridgeChecking, setBridgeChecking] = useState(false);
  const [bridgeScanning, setBridgeScanning] = useState(false);
  const [scannedIps, setScannedIps] = useState([]);
  const [bridgeCheckMsg, setBridgeCheckMsg] = useState('');
  const [paperWidthOverride, setPaperWidthOverride] = useState(null);
  const [lanRasterModeOverride, setLanRasterModeOverride] = useState(null);
  const [autoPrintPref, setAutoPrintPref] = useState(() => ({
    outletId: currentRestaurantId,
    enabled: readStoredAutoPrint(currentRestaurantId)
  }));
  const [savedWinPrinterPref, setSavedWinPrinterPref] = useState(null);
  const [showWinPrinterModal, setShowWinPrinterModal] = useState(false);
  const [winPrinters, setWinPrinters] = useState([]);
  const [loadingWinPrinters, setLoadingWinPrinters] = useState(false);
  const [winPrinterError, setWinPrinterError] = useState('');
  const [isIpSettingsUnlocked, setIsIpSettingsUnlocked] = useState(false);
  const [showIpAuthModal, setShowIpAuthModal] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [deliveryAutoPrintPref, setDeliveryAutoPrintPref] = useState(() => ({
    outletId: currentRestaurantId,
    enabled: readStoredDeliveryAutoPrint(currentRestaurantId)
  }));
  const [deliveryBgToast, setDeliveryBgToast] = useState('');
  const deliverySeenIdsRef = useRef(new Set());
  const deliveryHydratedRef = useRef(false);
  const deliveryAutoPrintEnabledRef = useRef(true);
  const deliveryRestaurantRef = useRef(null);
  const isWinApp = isWindowsDesktopApp();

  useEffect(() => {
    const unsubMenu = subscribeToMenuOverrides((next) => {
      setMenuOverrides(next);
    });
    const unsubOutlets = subscribeToCompanyAndOutlets((nextOutlets) => {
      setOutlets(nextOutlets);
    });
    const unsubPending = subscribeToPendingOfflineSync((cnt) => {
      setPendingSyncCount(cnt);
    }, currentRestaurantId);
    return () => {
      unsubMenu();
      unsubOutlets();
      unsubPending();
    };
  }, [currentRestaurantId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 680px)');
    const onChange = (e) => setIsMobileViewport(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    let active = true;
    reconnectSavedBlePrinter(() => setBleReady(false)).then(label => {
      if (active && label) {
        setBleReady(true);
      }
    });
    reconnectSavedUsbPrinter().then(label => {
      if (active && label) {
        setUsbReady(true);
        setUsbLabel(label);
      }
    });
    if (!isWindowsDesktopApp()) {
      checkWindowsBridgeHealth(450).then(info => {
        if (active && info?.ok) {
          if (info.printer) {
            setBridgePrinterName(info.printer);
            if (/epson|tm-|80/i.test(info.printer)) {
              setPrinterPaperWidth(currentRestaurantId, '80mm');
              setPaperWidthOverride({ outletId: currentRestaurantId, width: '80mm' });
            }
          } else if (getSavedEpsonLanIp(currentRestaurantId)) {
            setPrinterPaperWidth(currentRestaurantId, '80mm');
            setPaperWidthOverride({ outletId: currentRestaurantId, width: '80mm' });
          }
        }
      });
    }
    return () => {
      active = false;
    };
  }, [currentRestaurantId]);

  const restaurant = useMemo(() => {
    return outlets.find(o => o.id === currentRestaurantId) || getOutletById(currentRestaurantId);
  }, [outlets, currentRestaurantId]);

  const supportsDeliveryBgPrint = isDeliveryEnabledOutlet(restaurant?.id);
  const deliveryAutoPrintEnabled =
    deliveryAutoPrintPref.outletId === restaurant.id
      ? deliveryAutoPrintPref.enabled
      : readStoredDeliveryAutoPrint(restaurant.id);

  useEffect(() => {
    deliveryRestaurantRef.current = restaurant;
    deliveryAutoPrintEnabledRef.current = deliveryAutoPrintEnabled;
  }, [restaurant, deliveryAutoPrintEnabled]);

  const handleToggleDeliveryAutoPrint = () => {
    const next = !deliveryAutoPrintEnabled;
    setStoredDeliveryAutoPrint(restaurant.id, next);
    setDeliveryAutoPrintPref({ outletId: restaurant.id, enabled: next });
  };

  useEffect(() => {
    if (!isDeliveryEnabledOutlet(currentRestaurantId)) return undefined;

    let active = true;
    const pendingTimers = new Set();
    let toastTimer = null;

    const showBgToast = (msg) => {
      if (!active) return;
      setDeliveryBgToast(msg);
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (active) setDeliveryBgToast('');
      }, 4500);
    };

    deliverySeenIdsRef.current = new Set(getLocalDeliveryOrders(currentRestaurantId).map(o => o.id));
    deliveryHydratedRef.current = false;

    const unsubDelivery = subscribeToLocalDelivery(currentRestaurantId, ({ orders, autoPrintEnabled: nextAutoPrint, source }) => {
      if (typeof nextAutoPrint === 'boolean') {
        setDeliveryAutoPrintPref({ outletId: currentRestaurantId, enabled: nextAutoPrint });
      }
      if (source !== 'firebase') return;

      if (!deliveryHydratedRef.current) {
        orders.forEach(o => { if (o?.id) deliverySeenIdsRef.current.add(o.id); });
        deliveryHydratedRef.current = true;
        return;
      }

      const brandNewOrders = orders.filter(
        o => o?.id && !deliverySeenIdsRef.current.has(o.id) && o.status === 'new' && !o.isSampleDemo
      );
      orders.forEach(o => { if (o?.id) deliverySeenIdsRef.current.add(o.id); });

      brandNewOrders.forEach((ord) => {
        // Delay slightly so if Swiggy/Zomato Hub tab is open, it claims auto-print first
        const timerId = setTimeout(async () => {
          pendingTimers.delete(timerId);
          if (!active || !deliveryAutoPrintEnabledRef.current) return;
          if (!claimDeliveryOrderAutoPrint(currentRestaurantId, ord.id)) return;

          const platLabel = (ord.platform || ord.orderSource) === 'zomato' ? 'Zomato' : 'Swiggy';
          playDeliveryBellSound();
          showBgToast(`New ${platLabel} #${ord.id} — Printing to Counter printer...`);
          try {
            const msg = await printOrderAutomatically(ord, deliveryRestaurantRef.current, () => {});
            showBgToast(typeof msg === 'string' ? `${platLabel} #${ord.id}: ${msg}` : `Printed ${platLabel} #${ord.id}!`);
          } catch (err) {
            showBgToast(`${platLabel} #${ord.id} received (Printer: ${err?.message || 'check connection'})`);
          }
        }, 180);
        pendingTimers.add(timerId);
      });
    });

    return () => {
      active = false;
      unsubDelivery();
      pendingTimers.forEach(id => clearTimeout(id));
      if (toastTimer) clearTimeout(toastTimer);
    };
  }, [currentRestaurantId]);

  const supportsKannada = isKannadaSupportedOutlet(restaurant?.id);
  const menuLang = supportsKannada ? preferredMenuLang : 'en';
  const ui = getMenuUi(menuLang);

  const rawOutletLogo = restaurant?.logo || restaurant?.logoWhite || '';
  const [transparentLogoUrl, setTransparentLogoUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!rawOutletLogo) return () => { active = false; };
    getTransparentPrintLogoDataUrl(rawOutletLogo).then((cleanUrl) => {
      if (active && cleanUrl) {
        setTransparentLogoUrl(cleanUrl);
      }
    });
    return () => {
      active = false;
    };
  }, [rawOutletLogo]);

  const autoPrintEnabled =
    autoPrintPref.outletId === restaurant.id
      ? autoPrintPref.enabled
      : readStoredAutoPrint(restaurant.id);

  const handleToggleAutoPrint = () => {
    const next = !autoPrintEnabled;
    if (typeof window !== 'undefined') {
      localStorage.setItem(getPosAutoPrintStorageKey(restaurant.id), next ? 'true' : 'false');
    }
    setAutoPrintPref({ outletId: restaurant.id, enabled: next });
  };

  const sendToKitchenEnabled = Boolean(
    isDeskMode ||
    restaurant.defaultView === 'pos' ||
    canRoleAccessView(restaurant, 'cashier', 'kitchen')
  );

  const paperWidth =
    paperWidthOverride && paperWidthOverride.outletId === restaurant.id
      ? paperWidthOverride.width
      : getPrinterPaperWidth(restaurant.id);

  const handleTogglePaperWidth = () => {
    const nextWidth = paperWidth === '80mm' ? '58mm' : '80mm';
    setPrinterPaperWidth(restaurant.id, nextWidth);
    setPaperWidthOverride({ outletId: restaurant.id, width: nextWidth });
  };

  const lanRasterMode =
    lanRasterModeOverride && lanRasterModeOverride.outletId === restaurant.id
      ? lanRasterModeOverride.mode
      : getLanRasterMode(restaurant.id);

  const handleChangeLanRasterMode = (mode) => {
    const saved = setLanRasterMode(restaurant.id, mode);
    setLanRasterModeOverride({ outletId: restaurant.id, mode: saved });
  };

  const savedWinPrinter =
    savedWinPrinterPref && savedWinPrinterPref.outletId === restaurant.id
      ? savedWinPrinterPref.name
      : getSavedWindowsPrinter(restaurant.id);

  const handleOpenWinPrinterModal = async ({ resetLock = true } = {}) => {
    if (resetLock) {
      setIsIpSettingsUnlocked(false);
      setBridgeCheckMsg('');
    }
    setShowWinPrinterModal(true);
    setLoadingWinPrinters(true);
    setWinPrinterError('');
    try {
      const list = await listWindowsThermalPrinters();
      setWinPrinters(Array.isArray(list) ? list : []);
    } catch (err) {
      setWinPrinterError(err?.message || 'Unable to load installed Windows printers.');
    } finally {
      setLoadingWinPrinters(false);
    }
  };

  const handleCloseWinPrinterModal = () => {
    setShowWinPrinterModal(false);
    setIsIpSettingsUnlocked(false);
  };

  const handleCloseEpsonSetupModal = () => {
    setShowEpsonSetupModal(false);
    setIsIpSettingsUnlocked(false);
  };

  const handleSelectWinPrinter = (printerName) => {
    if (savedLanIp && !isIpSettingsUnlocked) {
      setShowIpAuthModal(true);
      return;
    }
    setSavedEpsonLanIp(restaurant.id, '');
    setSavedLanIp('');
    setLanIpInput('');
    setSavedWindowsPrinter(restaurant.id, printerName);
    setSavedWinPrinterPref({ outletId: restaurant.id, name: printerName });
    handleCloseWinPrinterModal();
  };

  const effectiveMenu = useMemo(() => {
    const allowHd = Boolean(restaurant.hasCocHd) && isHdMode;
    return getEffectiveMenu(allowHd ? 'hd' : 'regular', {
      includeOutOfStock: false,
      overrides: menuOverrides,
      outletId: restaurant.id
    });
  }, [isHdMode, menuOverrides, restaurant.id, restaurant.hasCocHd]);

  const activeCategories = effectiveMenu.categories;
  const activeIcons = effectiveMenu.categoryIcons;
  const activeCategory = isHdMode ? selectedHdCategory : selectedCategory;

  const rawDishes = effectiveMenu.items;

  const filteredDishes = useMemo(() => {
    return rawDishes.filter(dish => {
      if (activeCategory !== 'ALL' && dish.category !== activeCategory) return false;
      if (searchQuery.trim() && !matchesDishSearch(dish, searchQuery, supportsKannada)) {
        return false;
      }
      return true;
    });
  }, [rawDishes, activeCategory, searchQuery, supportsKannada]);

  const dishesByCategory = useMemo(() => {
    const groups = {};
    if (activeCategory === 'ALL') {
      activeCategories.forEach(cat => {
        const matching = filteredDishes.filter(d => d.category === cat);
        if (matching.length > 0) groups[cat] = matching;
      });
    } else if (filteredDishes.length > 0) {
      groups[activeCategory] = filteredDishes;
    }
    return groups;
  }, [filteredDishes, activeCategory, activeCategories]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .map(([dishId, quantity]) => {
        const dish = rawDishes.find(d => d.id === dishId);
        if (!dish || quantity <= 0) return null;
        return {
          id: dish.id,
          name: dish.name,
          displayName: getLocalizedDishName(dish, menuLang),
          price: dish.price,
          quantity
        };
      })
      .filter(Boolean);
  }, [cart, rawDishes, menuLang]);

  const totalItemsCount = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [cartItems]);

  const totalPrice = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }, [cartItems]);

  const parcelChargeTotal = parcelCount * PARCEL_UNIT_CHARGE;
  const grossBillTotal = totalPrice + parcelChargeTotal;
  const parsedDiscountInput = Math.max(0, Number(discountInput) || 0);
  const clampedDiscountPercent = discountType === 'percent' ? Math.min(parsedDiscountInput, 100) : 0;
  const rawDiscountAmount = discountType === 'percent'
    ? Math.round((grossBillTotal * clampedDiscountPercent) / 100)
    : parsedDiscountInput;
  const discountAmount = Math.min(grossBillTotal, Math.round(rawDiscountAmount));
  const finalBillTotal = Math.max(0, grossBillTotal - discountAmount);

  const updateQuantity = (dishId, delta) => {
    setCart(prev => {
      const next = (prev[dishId] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[dishId];
        return copy;
      }
      return { ...prev, [dishId]: next };
    });
  };

  const handleToggleBlePrinter = async () => {
    if (isPersistentBleConnected()) {
      disconnectPersistentBlePrinter();
      setBleReady(false);
      return;
    }
    try {
      setPrintError('');
      await connectPersistentBlePrinter(() => setBleReady(false));
      setBleReady(true);
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        setPrintError(err?.message || 'Could not pair Bluetooth printer.');
      }
    }
  };

  const handleToggleUsbPrinter = async () => {
    if (isPersistentUsbConnected()) {
      disconnectPersistentUsbPrinter();
      setUsbReady(false);
      setUsbLabel('');
      return;
    }
    try {
      setPrintError('');
      const label = await connectPersistentUsbPrinter();
      setUsbReady(true);
      setUsbLabel(label || 'EPSON Thermal');
      if (/epson|tm-|80/i.test(label || '')) {
        setPrinterPaperWidth(restaurant.id, '80mm');
        setPaperWidthOverride({ outletId: restaurant.id, width: '80mm' });
      }
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        setPrintError(err?.message || 'Could not connect EPSON USB printer.');
      }
    }
  };

  const handleCheckEpsonBridge = async () => {
    setBridgeChecking(true);
    setBridgeCheckMsg('');
    try {
      const info = await checkWindowsBridgeHealth(800);
      if (!info?.ok) {
        setBridgePrinterName('');
        setBridgeCheckMsg('Helper not running yet. Download & double-click Mysuru-Express-EPSON-Printer.cmd first.');
        return;
      }
      if (info.printer) {
        setBridgePrinterName(info.printer);
        setPrinterPaperWidth(restaurant.id, '80mm');
        setPaperWidthOverride({ outletId: restaurant.id, width: '80mm' });
        setBridgeCheckMsg(`Connected to Windows printer: ${info.printer} (80mm)!`);
      } else if (savedLanIp) {
        const reachable = await testWindowsBridgeLanIp(savedLanIp);
        setBridgeCheckMsg(
          reachable
            ? `Helper running & LAN ${savedLanIp}:9100 is READY!`
            : `Helper is running, but ${savedLanIp}:9100 did not answer. Check LAN cable / IP.`
        );
      } else {
        setBridgePrinterName('');
        setBridgeCheckMsg('Helper running! Click "Scan LAN" or enter your EPSON IP address below.');
      }
    } finally {
      setBridgeChecking(false);
    }
  };

  const handleScanLanPrinters = async () => {
    if (!isIpSettingsUnlocked) {
      setShowIpAuthModal(true);
      return;
    }
    setBridgeScanning(true);
    setBridgeCheckMsg('');
    try {
      const ips = await scanWindowsBridgeLanPrinters();
      setScannedIps(ips);
      if (ips.length === 1) {
        const clean = setSavedEpsonLanIp(restaurant.id, ips[0]);
        setLanIpInput(clean);
        setSavedLanIp(clean);
        setPrinterPaperWidth(restaurant.id, '80mm');
        setPaperWidthOverride({ outletId: restaurant.id, width: '80mm' });
        setBridgeCheckMsg(`Found EPSON LAN printer at ${clean}:9100 and saved!`);
      } else if (ips.length > 1) {
        setBridgeCheckMsg(`Found ${ips.length} LAN printers. Tap one below to select.`);
      } else {
        setBridgeCheckMsg('No Port 9100 printer found on router LAN. Plug the LAN cable into your router (or enter EPSON static IP like 192.168.192.168).');
      }
    } catch (err) {
      setBridgeCheckMsg(
        err?.message ||
          (isWinApp
            ? 'Could not scan LAN printers.'
            : 'Helper is not running yet. Start the .cmd file first.')
      );
    } finally {
      setBridgeScanning(false);
    }
  };

  const handleSaveLanIp = async (ipOverride = null) => {
    if (!isIpSettingsUnlocked) {
      setShowIpAuthModal(true);
      return;
    }
    const rawVal = String(ipOverride !== null ? ipOverride : lanIpInput).trim();
    if (!rawVal) {
      setSavedEpsonLanIp(restaurant.id, '');
      setSavedLanIp('');
      setLanIpInput('');
      setBridgeCheckMsg('Cleared saved LAN IP.');
      return;
    }
    const clean = normalizeLanIpInput(rawVal);
    if (!clean) {
      setSavedEpsonLanIp(restaurant.id, '');
      setSavedLanIp('');
      setLanIpInput('');
      setBridgeCheckMsg('127.0.0.1 is the local computer, not the printer. Click "Scan LAN" or enter the EPSON IP (e.g. 192.168.1.51).');
      return;
    }
    setBridgeChecking(true);
    setBridgeCheckMsg('');
    try {
      const ok = await testWindowsBridgeLanIp(clean);
      setSavedEpsonLanIp(restaurant.id, clean);
      setLanIpInput(clean);
      setSavedLanIp(clean);
      setPrinterPaperWidth(restaurant.id, '80mm');
      setPaperWidthOverride({ outletId: restaurant.id, width: '80mm' });
      setBridgeCheckMsg(
        ok
          ? `Connected silently to LAN ${clean}:9100 (80mm)!`
          : `Saved IP ${clean} (port 9100 did not respond yet — check router/cable or test print).`
      );
    } catch {
      setSavedEpsonLanIp(restaurant.id, clean);
      setSavedLanIp(clean);
      setBridgeCheckMsg(
        isWinApp
          ? `Saved IP ${clean}. Make sure printer LAN cable is plugged in.`
          : `Saved IP ${clean}. Start the Windows helper to test.`
      );
    } finally {
      setBridgeChecking(false);
    }
  };

  const handleTestEpsonPrint = async () => {
    setBridgeChecking(true);
    setBridgeCheckMsg('');
    try {
      const targetIp = isIpSettingsUnlocked ? (normalizeLanIpInput(lanIpInput) || savedLanIp) : savedLanIp;
      if (isIpSettingsUnlocked && isWinApp && targetIp && targetIp !== savedLanIp) {
        setSavedEpsonLanIp(restaurant.id, targetIp);
        setSavedLanIp(targetIp);
      }
      const sampleOrder = {
        id: 'TEST',
        orderSource: 'cafe-pos',
        orderType: 'regular',
        paymentMethod: 'cash',
        createdAt: new Date().toISOString(),
        items: [{ name: 'EPSON 80mm Test Slip', price: 1, quantity: 1 }],
        subtotalAmount: 1,
        discountAmount: 0,
        totalAmount: 1,
        notes: 'Counter Printer Test'
      };
      const msg = await printViaWindowsBridge(sampleOrder, restaurant, () => {}, bridgePrinterName, targetIp);
      setBridgeCheckMsg(msg);
    } catch (err) {
      setBridgeCheckMsg(err?.message || 'Test print failed.');
    } finally {
      setBridgeChecking(false);
    }
  };

  const triggerAutomaticPrint = async (order, { forceSelectSerial = false } = {}) => {
    setPrintError('');
    setPrintSuccess(false);
    setIsPrinting(true);
    setPrintStatus('Printing bill...');
    let guardTimer = null;
    try {
      const printPromise = printOrderAutomatically(
        order,
        restaurant,
        (status) => {
          setPrintStatus(status);
        },
        { forceSelectSerial }
      );
      const guardPromise = new Promise((_, reject) => {
        guardTimer = setTimeout(() => {
          reject(new Error('Printer timed out. Turn printer OFF/ON or reconnect and tap Reprint.'));
        }, 28000);
      });
      const msg = await Promise.race([printPromise, guardPromise]);
      setBleReady(isPersistentBleConnected());
      setDidPrintReceipt(true);
      setPrintSuccess(true);
      setPrintStatus(typeof msg === 'string' ? msg : 'Bill printed!');
    } catch (err) {
      setBleReady(isPersistentBleConnected());
      if (err?.name === 'NotFoundError' || err?.message?.includes('User cancelled') || err?.message?.includes('No port selected')) {
        setPrintStatus('');
        setPrintError('Printer selection cancelled. Order is saved — tap Reprint below to print.');
      } else {
        setPrintStatus('');
        setPrintError(err?.message || 'Could not print automatically. Order is saved — tap View / Reprint.');
      }
    } finally {
      if (guardTimer) clearTimeout(guardTimer);
      setIsPrinting(false);
    }
  };

  const handleOpenBillPrompt = () => {
    if (totalItemsCount === 0) return;
    setBilledOrder(null);
    setParcelCount(0);
    setDiscountType('flat');
    setDiscountInput('');
    setPrintStatus('');
    setPrintError('');
    setPrintSuccess(false);
    setDidPrintReceipt(false);
    setIsBillModalOpen(true);
  };

  const handleSelectPaymentAndPrint = async (paymentMethod) => {
    if (totalItemsCount === 0) return;

    const sendToKitchen = sendToKitchenEnabled && !isHdMode;
    const englishBillItems = cartItems.map(({ id, name, price, quantity }) => ({
      id,
      name,
      price,
      quantity
    }));
    const finalItems = parcelCount > 0
      ? [
          ...englishBillItems,
          {
            id: 'parcel-charge',
            name: 'Parcel Charge',
            price: PARCEL_UNIT_CHARGE,
            quantity: parcelCount
          }
        ]
      : englishBillItems;

    const newOrder = placeOrder({
      restaurantId: restaurant.id,
      items: finalItems,
      totalAmount: finalBillTotal,
      subtotalAmount: grossBillTotal,
      discountType: discountAmount > 0 ? discountType : null,
      discountValue: discountAmount > 0
        ? (discountType === 'percent' ? clampedDiscountPercent : discountAmount)
        : 0,
      discountAmount,
      notes: orderNotes,
      orderType: isHdMode ? 'hd' : 'regular',
      paymentMethod,
      status: sendToKitchen ? 'preparing' : 'completed',
      dismissedFromKitchen: !sendToKitchen,
      orderSource: 'cafe-pos',
      skipKitchenAutoPrint: true,
      parcelCount,
      parcelCharge: parcelChargeTotal
    });

    setBilledOrder(newOrder);
    setCart({});
    setOrderNotes('');
    setParcelCount(0);
    setDiscountType('flat');
    setDiscountInput('');

    if (autoPrintEnabled) {
      await triggerAutomaticPrint(newOrder);
    } else {
      setIsPrinting(false);
      setPrintError('');
      setDidPrintReceipt(false);
      setPrintSuccess(true);
      setPrintStatus(
        sendToKitchen
          ? 'Sent to Kitchen View (Auto-Print OFF)'
          : 'Order recorded as Done (Auto-Print OFF)'
      );
    }
  };

  const handleOpenCocHd = () => {
    if (isHdAuthenticated) {
      setCart({});
      setSearchQuery('');
      setSelectedHdCategory('ALL');
      setIsHdMode(true);
    } else {
      setShowHdAuthModal(true);
    }
  };

  const handleHdAuthSuccess = () => {
    setIsHdAuthenticated(true);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(HD_AUTH_STORAGE_KEY, 'true');
    }
    setShowHdAuthModal(false);
    setCart({});
    setSearchQuery('');
    setSelectedHdCategory('ALL');
    setIsHdMode(true);
  };

  const handleExitHdMode = (lockAfterExit = false) => {
    setCart({});
    setSearchQuery('');
    setIsHdMode(false);
    setSelectedCategory('ALL');
    if (lockAfterExit) {
      setIsHdAuthenticated(false);
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(HD_AUTH_STORAGE_KEY);
      }
    }
  };

  const handleStartNextOrder = () => {
    setIsBillModalOpen(false);
    setBilledOrder(null);
    setParcelCount(0);
    setDiscountType('flat');
    setDiscountInput('');
    setPrintStatus('');
    setPrintError('');
    setPrintSuccess(false);
    setDidPrintReceipt(false);
  };

  return (
    <div className="pos-page-wrapper">
      {/* Compact White Counter POS Controls Strip */}
      <div
        className={`reports-toolbar-card pos-toolbar-card${(pendingSyncCount > 0 || deliveryBgToast) ? ' has-pending-sync' : ''}`}
      >
        {(pendingSyncCount > 0 || deliveryBgToast) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
            {pendingSyncCount > 0 && (
              <div className="pos-pending-sync-pill">
                <span>
                  {pendingSyncCount} offline bill{pendingSyncCount > 1 ? 's' : ''} queued (will sync when online)
                </span>
              </div>
            )}
            {deliveryBgToast && (
              <div className="pos-pending-sync-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', background: '#ECFDF5', color: '#065F46', borderColor: '#A7F3D0' }} id="pos-delivery-bg-toast">
                <Bike size={13} />
                <span>{deliveryBgToast}</span>
              </div>
            )}
          </div>
        )}

        <div className="reports-toolbar-actions">
          {supportsKannada && <MenuLanguageToggle idPrefix="pos" />}

          {supportsDeliveryBgPrint && (
            <button
              type="button"
              role="switch"
              aria-checked={deliveryAutoPrintEnabled}
              onClick={handleToggleDeliveryAutoPrint}
              className={`reports-action-btn ${deliveryAutoPrintEnabled ? 'rawbt' : 'secondary'}`}
              title={
                deliveryAutoPrintEnabled
                  ? 'Background Swiggy/Zomato Auto-Print is ON (prints online orders automatically even while on Counter POS). Click to pause.'
                  : 'Background Swiggy/Zomato Auto-Print is OFF. Click to print incoming online orders automatically from Counter POS.'
              }
              id="pos-delivery-autoprint-toggle-btn"
            >
              <Bike size={13} />
              <span>{deliveryAutoPrintEnabled ? 'Online Print: ON' : 'Online Print: OFF'}</span>
            </button>
          )}

          <button
            type="button"
            role="switch"
            aria-checked={autoPrintEnabled}
            onClick={handleToggleAutoPrint}
            className={`reports-action-btn ${autoPrintEnabled ? 'rawbt' : 'secondary'}`}
            title={
              autoPrintEnabled
                ? 'Auto-Print is ON (bills print automatically after payment). Click to turn OFF.'
                : 'Auto-Print is OFF by default. Click to turn ON automatic receipt printing.'
            }
            id="pos-autoprint-toggle-btn"
          >
            <Printer size={13} />
            <span>{autoPrintEnabled ? 'Auto-Print: ON' : 'Auto-Print: OFF'}</span>
          </button>

          {isWinApp && (
            <button
              type="button"
              onClick={() => handleOpenWinPrinterModal({ resetLock: true })}
              className={`reports-action-btn ${savedWinPrinter || savedLanIp || bleReady ? 'rawbt' : 'bluetooth'}`}
              title={
                savedLanIp
                  ? `Direct LAN Printer: ${savedLanIp}:9100 (${paperWidth})`
                  : savedWinPrinter
                  ? `Windows Printer: ${savedWinPrinter} (${paperWidth})`
                  : bleReady
                  ? 'Bluetooth BLE Printer Ready'
                  : 'Connect LAN / USB / Bluetooth printer'
              }
              id="pos-usb-printer-btn"
            >
              <Printer size={13} />
              <span>
                {savedLanIp
                  ? `LAN: ${savedLanIp}`
                  : savedWinPrinter
                  ? `Printer: ${savedWinPrinter.slice(0, 14)}`
                  : bleReady
                  ? 'BLE Printer Ready'
                  : 'Printer Setup'}
              </span>
            </button>
          )}

          {!isWinApp && !isMobileViewport && (
            <button
              type="button"
              onClick={() => {
                setIsIpSettingsUnlocked(false);
                setBridgeCheckMsg('');
                setShowEpsonSetupModal(true);
              }}
              className={`reports-action-btn ${(bridgePrinterName || savedLanIp || usbReady || bleReady) ? 'rawbt' : 'secondary'}`}
              title={
                savedLanIp
                  ? `Silent EPSON Ready: LAN ${savedLanIp}`
                  : bridgePrinterName
                  ? `Silent EPSON Ready: ${bridgePrinterName}`
                  : usbReady
                  ? `USB Connected: ${usbLabel}`
                  : bleReady
                  ? 'Bluetooth Printer Connected'
                  : 'Configure Counter Printer (LAN / USB / Bluetooth)'
              }
              id="pos-chrome-epson-btn"
            >
              <Printer size={13} />
              <span>
                {savedLanIp
                  ? `EPSON: ${savedLanIp}`
                  : bridgePrinterName
                  ? `EPSON: ${bridgePrinterName.slice(0, 12)}`
                  : usbReady
                  ? `USB: ${(usbLabel || 'EPSON').slice(0, 12)}`
                  : bleReady
                  ? 'BLE Ready'
                  : 'Printer Setup'}
              </span>
            </button>
          )}

          {!isWinApp && isMobileViewport && (
            <button
              type="button"
              onClick={handleToggleBlePrinter}
              className={`reports-action-btn ${bleReady ? 'rawbt' : 'bluetooth'}`}
              title={bleReady ? 'Bluetooth BLE printer connected (click to disconnect)' : 'Pair Bluetooth thermal printer'}
              id="pos-printer-connect-btn"
            >
              <Bluetooth size={13} />
              <span>{bleReady ? 'BLE Ready' : 'Pair Printer'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="pos-workspace">
        {/* Left: Search, 3-Row Categories & Dishes */}
        <div className="pos-menu-pane">
          <div className="pos-menu-controls">
            {isHdMode && (
              <div className="hd-mode-banner">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Building2 size={14} color="#D4B886" />
                  <span>COC HD • HOTEL ONLY MENU</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="hd-banner-btn"
                    onClick={() => handleExitHdMode(false)}
                    title="Switch back to Regular Cafe Menu"
                  >
                    Regular Menu
                  </button>
                  <button
                    type="button"
                    className="hd-banner-btn lock"
                    onClick={() => handleExitHdMode(true)}
                    title="Lock COC HD and return to regular counter menu"
                    id="pos-lock-coc-hd-btn"
                  >
                    <Lock size={11} />
                    <span>Lock</span>
                  </button>
                </div>
              </div>
            )}

            <div className="menu-search-row" style={{ maxWidth: '100%', marginBottom: '0.65rem' }}>
              <div className="search-box">
                <Search className="search-icon-left" size={16} />
                <input
                  id="pos-search-input"
                  type="text"
                  placeholder={
                    isHdMode
                      ? ui.searchHd
                      : restaurant.hasCocHd
                        ? ui.searchCocDishes
                        : ui.searchDishes
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button className="search-clear-right" onClick={() => setSearchQuery('')}>
                    <X size={12} />
                  </button>
                )}
              </div>
              <MenuViewToggle
                viewMode={effectiveViewMode}
                onChange={handleSetViewMode}
                idPrefix="pos"
                showGrid8
                hideGrid8={isMobileViewport}
              />
            </div>

            {!isHdMode ? (
              <div className="category-carousel">
                {splitCategoriesIntoRows(activeCategories, restaurant.hasCocHd ? ['__COC_HD__'] : []).map((row, rowIdx) => (
                  <div key={rowIdx} className="category-row">
                    {row.map(category => {
                      if (category === '__COC_HD__') {
                        return (
                          <button
                            key="__COC_HD__"
                            type="button"
                            className="cat-pill"
                            onClick={handleOpenCocHd}
                            id="pos-coc-hd-menu-btn"
                            title="Open Hotel-Only COC HD Menu (Passcode Required)"
                          >
                            {isHdAuthenticated ? <Building2 size={12} /> : <Lock size={11} />}
                            <span>COC HD</span>
                          </button>
                        );
                      }
                      return (
                        <button
                          key={category}
                          type="button"
                          className={`cat-pill ${selectedCategory === category ? 'active' : ''}`}
                          onClick={() => setSelectedCategory(category)}
                        >
                          <CategoryIcon category={category} icon={activeIcons[category]} size={13} />
                          <span>{getLocalizedCategoryLabel(category, menuLang)}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            ) : (
              <div className="category-carousel">
                {splitCategoriesIntoRows(activeCategories).map((row, rowIdx) => (
                  <div key={rowIdx} className="category-row">
                    {row.map(category => (
                      <button
                        key={category}
                        type="button"
                        className={`cat-pill ${selectedHdCategory === category ? 'active' : ''}`}
                        onClick={() => setSelectedHdCategory(category)}
                      >
                        <CategoryIcon category={category} icon={category === 'ALL' ? 'hotel' : activeIcons[category]} size={13} />
                        <span>{getLocalizedCategoryLabel(category, menuLang)}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pos-dishes-scroll">
            {Object.keys(dishesByCategory).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#78716C', background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--color-border)' }}>
                <p>{ui.noDishesFound} "{searchQuery}".</p>
                <button
                  style={{ marginTop: '0.5rem', color: '#926E38', fontWeight: '700' }}
                  onClick={() => {
                    setSearchQuery('');
                    if (isHdMode) {
                      setSelectedHdCategory('ALL');
                    } else {
                      setSelectedCategory('ALL');
                    }
                  }}
                >
                  {ui.resetFilters}
                </button>
              </div>
            ) : (
              Object.entries(dishesByCategory).map(([catName, dishes]) => (
                <div key={catName} style={{ marginBottom: '1rem' }}>
                  <div className="category-group-title" style={{ marginTop: 0 }}>
                    <CategoryIcon category={catName} icon={activeIcons[catName]} size={16} />
                    <span>{getLocalizedCategoryLabel(catName, menuLang)}</span>
                  </div>

                  <div className={`pos-dishes-grid ${POS_GRID_CLASS[effectiveViewMode] || ''}`}>
                    {dishes.map(dish => (
                      <MenuDishCard
                        key={dish.id}
                        dish={dish}
                        currency={restaurant.currency}
                        qty={cart[dish.id] || 0}
                        onUpdateQuantity={updateQuantity}
                        viewMode={effectiveViewMode}
                        addButtonId={`pos-add-${dish.id}`}
                        lazyImage
                        language={menuLang}
                      />
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Sticky Counter Cart & Bill Panel (Desktop / Tablet) */}
        <aside className="pos-cart-pane">
          <div className="pos-cart-card">
            <div className="pos-cart-head">
              <div>
                <h3>{ui.currentCounterBill}</h3>
                <span>{totalItemsCount} {totalItemsCount === 1 ? ui.itemSelectedSingle : ui.itemSelectedPlural}</span>
              </div>
              {totalItemsCount > 0 && (
                <button
                  type="button"
                  className="pos-clear-cart-btn"
                  onClick={() => setCart({})}
                  title="Clear current counter cart"
                >
                  <Trash2 size={13} />
                  <span>{ui.clear}</span>
                </button>
              )}
            </div>

            <div className="pos-cart-items">
              {cartItems.length === 0 ? (
                <div className="pos-cart-empty">
                  <Printer size={28} color="#C5A880" />
                  <p>{ui.emptyCartLead}<strong>+ {ui.add}</strong>{ui.emptyCartTail}</p>
                </div>
              ) : (
                cartItems.map(item => (
                  <div key={item.id} className="pos-cart-item-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="sheet-item-title">{item.displayName || item.name}</div>
                      <span style={{ fontSize: '0.72rem', color: '#78716C' }}>
                        {restaurant.currency}{item.price} {ui.each}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexShrink: 0 }}>
                      <div className="stepper-row pos-cart-stepper">
                        <button type="button" onClick={() => updateQuantity(item.id, -1)} aria-label={`Decrease ${item.displayName || item.name}`}>
                          <Minus size={14} strokeWidth={2.75} />
                        </button>
                        <span className="stepper-val">{item.quantity}</span>
                        <button type="button" onClick={() => updateQuantity(item.id, 1)} aria-label={`Increase ${item.displayName || item.name}`}>
                          <Plus size={14} strokeWidth={2.75} />
                        </button>
                      </div>
                      <strong style={{ minWidth: '46px', textAlign: 'right', fontSize: '0.88rem', fontVariantNumeric: 'tabular-nums' }}>
                        {restaurant.currency}{item.price * item.quantity}
                      </strong>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Kitchen Note */}
            <div className="pos-cart-options">
              <input
                type="text"
                className="pos-note-input"
                placeholder={ui.optionalNote}
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
              />
            </div>

            <div className="pos-cart-foot">
              <div className="bill-total-row" style={{ marginBottom: '0.7rem' }}>
                <span>{ui.totalAmount}</span>
                <span style={{ color: '#15803D', fontVariantNumeric: 'tabular-nums' }}>
                  {restaurant.currency}{totalPrice}
                </span>
              </div>

              <button
                type="button"
                className="btn-pos-bill"
                disabled={totalItemsCount === 0}
                onClick={handleOpenBillPrompt}
                id="pos-bill-btn"
              >
                <span>{ui.bill}{totalPrice > 0 ? ` • ${restaurant.currency}${totalPrice}` : ''}</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Floating Bill Bar */}
      {totalItemsCount > 0 && !isBillModalOpen && (
        <div className="floating-cart-panel pos-mobile-float-bar">
          <div className="cart-panel-summary">
            <span>{totalItemsCount} {totalItemsCount === 1 ? ui.itemSelectedSingle : ui.itemSelectedPlural} • {isHdMode ? 'COC HD' : 'Counter'}</span>
            <strong>{restaurant.currency}{totalPrice}</strong>
          </div>
          <button
            type="button"
            className="btn-view-cart"
            onClick={handleOpenBillPrompt}
            id="pos-mobile-bill-btn"
          >
            <span>{ui.bill}</span>
          </button>
        </div>
      )}

      {/* Bill Payment Prompt (Before Print) & Auto-Print Status Modal */}
      {isBillModalOpen && (
        <div
          className="receipt-modal-backdrop"
          onClick={() => {
            if (!isPrinting) handleStartNextOrder();
          }}
          id="pos-bill-modal-backdrop"
        >
          <div className="receipt-modal-card pos-payment-modal" onClick={(e) => e.stopPropagation()}>
            <div className="receipt-modal-head">
              <button
                type="button"
                onClick={handleStartNextOrder}
                disabled={isPrinting}
                className="receipt-close-btn"
                title="Close"
              >
                <X size={16} />
              </button>
              {restaurant?.printerHeaderImage || restaurant?.id === 'mysuru-express' ? (
                <div className="pos-printer-header-banner-wrap">
                  <img
                    src={restaurant?.printerHeaderImage || '/mysuru-express-printer-header.png'}
                    alt={`${restaurant?.name || 'Mysuru Express'} Header`}
                    className="pos-printer-header-banner"
                  />
                </div>
              ) : (
                <div className="pos-bill-brand-head">
                  {rawOutletLogo ? (
                    <img
                      src={transparentLogoUrl || rawOutletLogo}
                      alt={restaurant.name}
                      className="pos-bill-logo-img"
                    />
                  ) : (
                    <div className="outlet-monogram-badge pos-bill-logo-fallback">
                      {(restaurant?.name || 'MC').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="pos-bill-brand-text">
                    <span className="pos-bill-outlet-name">
                      {(restaurant?.name || 'MYSURU EXPRESS').toUpperCase()}
                    </span>
                    {restaurant?.tagline && (
                      <span className="pos-bill-outlet-sub">{restaurant.tagline}</span>
                    )}
                  </div>
                </div>
              )}
              <h2 className="receipt-cafe-title">
                {billedOrder
                  ? `TOKEN ${billedOrder.id}`
                  : isHdMode
                  ? 'COC HD BILL'
                  : 'COUNTER BILL'}
              </h2>
              <p className="receipt-cafe-meta">
                {billedOrder
                  ? `${billedOrder.orderType === 'hd' ? 'COC HD • ' : 'Recorded • '}${billedOrder.paymentMethod === 'upi' ? 'ONLINE (UPI)' : 'CASH'}`
                  : autoPrintEnabled
                  ? 'Select Payment Method Before Printing'
                  : 'Select Payment Method to Complete Order'}
              </p>
            </div>

            {!billedOrder ? (
              <>
                {/* Itemized Summary Before Selecting Payment */}
                <div className="pos-modal-items-summary">
                  {cartItems.map(item => (
                    <div key={item.id} className="pos-modal-line">
                      <span>{item.quantity}× {item.name}</span>
                      <strong>{restaurant.currency}{item.price * item.quantity}</strong>
                    </div>
                  ))}
                  {parcelCount > 0 && (
                    <div className="pos-modal-line pos-modal-parcel-line">
                      <span>{parcelCount}× Parcel Charge ({restaurant.currency}{PARCEL_UNIT_CHARGE})</span>
                      <strong>{restaurant.currency}{parcelChargeTotal}</strong>
                    </div>
                  )}
                  {discountAmount > 0 && (
                    <div className="pos-modal-line pos-modal-discount-line">
                      <span>
                        Discount{discountType === 'percent' ? ` (${clampedDiscountPercent}%)` : ''}
                      </span>
                      <strong>−{restaurant.currency}{discountAmount}</strong>
                    </div>
                  )}
                </div>

                {/* Parcel Charge Stepper (Always visible before printing bill) */}
                <div className="pos-parcel-bar" id="pos-parcel-bar">
                  <div className="pos-parcel-info">
                    <span className="pos-parcel-title">Parcel Charge</span>
                    <span className="pos-parcel-sub">
                      {restaurant.currency}{PARCEL_UNIT_CHARGE} per parcel{parcelCount > 0 ? ` • +${restaurant.currency}${parcelChargeTotal}` : ''}
                    </span>
                  </div>

                  <div className="pos-parcel-stepper" role="group" aria-label="Parcel count">
                    <button
                      type="button"
                      className="pos-parcel-step-btn"
                      onClick={() => setParcelCount(prev => Math.max(0, prev - 1))}
                      disabled={parcelCount === 0}
                      aria-label="Decrease parcel count"
                      id="pos-parcel-dec-btn"
                    >
                      −
                    </button>
                    <span className="pos-parcel-count" id="pos-parcel-count">{parcelCount}</span>
                    <button
                      type="button"
                      className="pos-parcel-step-btn"
                      onClick={() => setParcelCount(prev => prev + 1)}
                      aria-label="Increase parcel count"
                      id="pos-parcel-inc-btn"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Optional Discount Bar (₹ Flat or % off before printing bill) */}
                <div className="pos-discount-bar" id="pos-discount-bar">
                  <div className="pos-parcel-info">
                    <span className="pos-parcel-title">Discount</span>
                    <span className="pos-discount-sub">
                      {discountAmount > 0
                        ? `−${restaurant.currency}${discountAmount}${discountType === 'percent' ? ` (${clampedDiscountPercent}% off)` : ' off'}`
                        : 'Optional ₹ or % off'}
                    </span>
                  </div>

                  <div className="pos-discount-controls">
                    <div className="pos-discount-mode-switch" role="group" aria-label="Discount type">
                      <button
                        type="button"
                        className={`pos-discount-mode-btn ${discountType === 'flat' ? 'active' : ''}`}
                        onClick={() => setDiscountType('flat')}
                        id="pos-discount-mode-flat"
                      >
                        {restaurant.currency}
                      </button>
                      <button
                        type="button"
                        className={`pos-discount-mode-btn ${discountType === 'percent' ? 'active' : ''}`}
                        onClick={() => setDiscountType('percent')}
                        id="pos-discount-mode-percent"
                      >
                        %
                      </button>
                    </div>

                    <input
                      id="pos-discount-input"
                      type="number"
                      min="0"
                      max={discountType === 'percent' ? 100 : grossBillTotal}
                      step="1"
                      inputMode="numeric"
                      className="pos-discount-input"
                      placeholder="0"
                      value={discountInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          setDiscountInput('');
                          return;
                        }
                        const num = Math.max(0, Number(raw) || 0);
                        setDiscountInput(discountType === 'percent' && num > 100 ? '100' : raw);
                      }}
                      aria-label="Discount amount"
                    />

                    {discountInput !== '' && (
                      <button
                        type="button"
                        className="pos-discount-clear-btn"
                        onClick={() => setDiscountInput('')}
                        title="Clear discount"
                        aria-label="Clear discount"
                        id="pos-discount-clear-btn"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="pos-modal-total-strip">
                  <span>Total Bill Amount</span>
                  <strong className="pos-modal-total-amount">{restaurant.currency}{finalBillTotal}</strong>
                </div>

                <div className="pos-payment-choice-section">
                  <p className="pos-payment-prompt-label">
                    Select Payment Method
                  </p>
                  <div className="pos-payment-choice-grid">
                    <button
                      type="button"
                      className="pos-pay-choice-btn online"
                      onClick={() => handleSelectPaymentAndPrint('upi')}
                      id="pos-pay-online-btn"
                    >
                      <Smartphone size={20} />
                      <strong>Online</strong>
                      <span>UPI / QR</span>
                    </button>

                    <button
                      type="button"
                      className="pos-pay-choice-btn cash"
                      onClick={() => handleSelectPaymentAndPrint('cash')}
                      id="pos-pay-cash-btn"
                    >
                      <Banknote size={20} />
                      <strong>Cash</strong>
                      <span>Counter Cash</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="pos-modal-items-summary">
                  {billedOrder.items.map(item => (
                    <div key={item.id} className="pos-modal-line">
                      <span>{item.quantity}× {item.name}</span>
                      <strong>{restaurant.currency}{item.price * item.quantity}</strong>
                    </div>
                  ))}
                  {billedOrder.discountAmount > 0 && (
                    <>
                      <div className="pos-modal-line" style={{ color: '#78716C', marginTop: '0.25rem' }}>
                        <span>Subtotal</span>
                        <span>{restaurant.currency}{billedOrder.subtotalAmount || (billedOrder.totalAmount + billedOrder.discountAmount)}</span>
                      </div>
                      <div className="pos-modal-line pos-modal-discount-line">
                        <span>
                          Discount{billedOrder.discountType === 'percent' && billedOrder.discountValue ? ` (${billedOrder.discountValue}%)` : ''}
                        </span>
                        <strong>−{restaurant.currency}{billedOrder.discountAmount}</strong>
                      </div>
                    </>
                  )}
                  <div className="pos-modal-total">
                    <span>Total Paid ({billedOrder.paymentMethod === 'upi' ? 'Online' : 'Cash'})</span>
                    <strong className="pos-modal-total-amount">{restaurant.currency}{billedOrder.totalAmount}</strong>
                  </div>
                </div>

                {printStatus && (
                  <div className={`receipt-status-banner ${printSuccess ? 'success' : 'info'}`} style={{ margin: '0.75rem 1.25rem 0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      {printSuccess ? <CheckCircle2 size={15} /> : <Loader2 size={15} className="spin-slow" />}
                      <span>{printStatus}</span>
                    </div>
                  </div>
                )}

                {printError && (
                  <div className="receipt-status-banner error" style={{ margin: '0.75rem 1.25rem 0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <AlertCircle size={15} style={{ flexShrink: 0 }} />
                      <span>{printError}</span>
                    </div>
                  </div>
                )}

                <div className="pos-receipt-footer">
                  <div className="pos-receipt-secondary-row">
                    <button
                      type="button"
                      onClick={() => triggerAutomaticPrint(billedOrder)}
                      disabled={isPrinting}
                      className="reports-action-btn rawbt pos-footer-btn"
                      id="pos-reprint-btn"
                    >
                      {isPrinting ? <Loader2 size={14} className="spin-slow" /> : <Printer size={14} />}
                      <span>{isPrinting ? 'Printing...' : didPrintReceipt ? 'Reprint Bill' : 'Print Bill'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReceiptPreviewOrder(billedOrder)}
                      className="reports-action-btn secondary pos-footer-btn"
                    >
                      <span>View Bill</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleStartNextOrder}
                    className="btn-pos-next-order"
                    id="pos-next-order-btn"
                  >
                    <span>Next Order</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {receiptPreviewOrder && (
        <ReceiptModal
          order={receiptPreviewOrder}
          restaurant={restaurant}
          onClose={() => setReceiptPreviewOrder(null)}
        />
      )}

      {showWinPrinterModal && (
        <div
          className="receipt-modal-backdrop"
          onClick={handleCloseWinPrinterModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="win-printer-modal-title"
        >
          <div
            className="receipt-modal-card pos-payment-modal"
            style={{ maxWidth: '450px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="receipt-modal-head" style={{ textAlign: 'left', padding: '1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                <div>
                  <h3 id="win-printer-modal-title" style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                    Windows Counter Printer (LAN / USB)
                  </h3>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', opacity: 0.78 }}>
                    Direct LAN IP (Port 9100) needs zero driver • USB works via Windows spooler ({paperWidth} roll)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCloseWinPrinterModal}
                  aria-label="Close printer picker"
                  style={{ background: 'rgba(255,255,255,0.12)', color: '#FFF', borderRadius: '8px', padding: '0.35rem', flexShrink: 0 }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div style={{ padding: '0.9rem 1.25rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '78vh', overflowY: 'auto' }}>
              <div style={{ background: '#FAF6F0', padding: '0.75rem 0.85rem', borderRadius: '10px', border: '1px solid #E5D9C5', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                    Direct LAN Printer (Port 9100)
                  </span>
                  {isIpSettingsUnlocked ? (
                    <button
                      type="button"
                      onClick={handleScanLanPrinters}
                      disabled={bridgeScanning}
                      className="reports-action-btn rawbt"
                      style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem' }}
                      id="win-scan-lan-btn"
                    >
                      {bridgeScanning ? <Loader2 size={12} className="spin-slow" /> : <RefreshCw size={12} />}
                      <span>{bridgeScanning ? 'Scanning...' : 'Scan LAN'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowIpAuthModal(true)}
                      className="reports-action-btn secondary"
                      style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem' }}
                      id="win-unlock-ip-btn"
                    >
                      <Lock size={12} />
                      <span>Unlock IP (PIN)</span>
                    </button>
                  )}
                </div>

                {isIpSettingsUnlocked && scannedIps.length > 0 && (
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {scannedIps.map((ip) => (
                      <button
                        key={ip}
                        type="button"
                        className={`reports-action-btn ${savedLanIp === ip ? 'rawbt' : 'secondary'}`}
                        onClick={() => handleSaveLanIp(ip)}
                      >
                        <span>Select {ip}:9100</span>
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    className="pos-note-input"
                    style={{
                      flex: 1,
                      margin: 0,
                      background: isIpSettingsUnlocked ? '#FFF' : '#F3EFE9',
                      color: isIpSettingsUnlocked ? '#1C1917' : '#78716C'
                    }}
                    placeholder="Printer IP (e.g. 192.168.1.51)"
                    value={isIpSettingsUnlocked ? lanIpInput : (savedLanIp || 'Locked — Enter PIN to set IP')}
                    readOnly={!isIpSettingsUnlocked}
                    disabled={!isIpSettingsUnlocked}
                    onChange={(e) => setLanIpInput(e.target.value)}
                    id="win-epson-lan-ip-input"
                  />
                  {isIpSettingsUnlocked ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSaveLanIp()}
                        disabled={bridgeChecking}
                        className="reports-action-btn bluetooth"
                        id="win-save-lan-ip-btn"
                      >
                        <span>Save IP</span>
                      </button>
                      {savedLanIp && (
                        <button
                          type="button"
                          onClick={() => handleSaveLanIp('')}
                          disabled={bridgeChecking}
                          className="reports-action-btn secondary"
                          title="Clear Direct LAN IP and use Windows USB/Spooler printer instead"
                          id="win-clear-lan-ip-btn"
                        >
                          <span>Clear</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        fontSize: '0.73rem',
                        fontWeight: 600,
                        color: '#78716C',
                        padding: '0 0.35rem'
                      }}
                    >
                      <Lock size={12} />
                      <span>Locked</span>
                    </span>
                  )}
                </div>

                {isIpSettingsUnlocked && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.73rem', fontWeight: 600, color: '#15803D' }}>
                    <Unlock size={12} />
                    <span>IP editing unlocked for this session</span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 600, opacity: 0.85 }}>Paper Roll &amp; Format:</span>
                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={handleTogglePaperWidth}
                      className="reports-action-btn secondary"
                      style={{ padding: '0.3rem 0.6rem', fontSize: '0.74rem' }}
                      id="pos-paper-width-btn"
                      title="Toggle 80mm / 58mm roll width"
                    >
                      <span>Roll: {paperWidth}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangeLanRasterMode('gs-l')}
                      className={`reports-action-btn ${lanRasterMode === 'gs-l' ? 'rawbt' : 'secondary'}`}
                      style={{ padding: '0.3rem 0.6rem', fontSize: '0.74rem' }}
                      id="win-raster-epson-btn"
                    >
                      <span>EPSON (TM)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangeLanRasterMode('gs-v-0')}
                      className={`reports-action-btn ${lanRasterMode === 'gs-v-0' ? 'rawbt' : 'secondary'}`}
                      style={{ padding: '0.3rem 0.6rem', fontSize: '0.74rem' }}
                      id="win-raster-pos80-btn"
                    >
                      <span>Standard (POS-80)</span>
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.76rem', opacity: 0.85 }}>
                    {savedLanIp ? `Active LAN: ${savedLanIp}:9100 (${paperWidth})` : 'No LAN IP saved'}
                  </span>
                  <button
                    type="button"
                    onClick={handleTestEpsonPrint}
                    disabled={bridgeChecking || (!savedLanIp && !normalizeLanIpInput(lanIpInput))}
                    className="reports-action-btn rawbt"
                    style={{ padding: '0.38rem 0.75rem', fontSize: '0.76rem' }}
                    id="win-test-lan-btn"
                  >
                    <Printer size={13} />
                    <span>Test LAN Print</span>
                  </button>
                </div>

                {bridgeCheckMsg && (
                  <div className="receipt-status-banner info" style={{ margin: 0 }}>
                    <span>{bridgeCheckMsg}</span>
                  </div>
                )}
              </div>

              <details style={{ border: '1px solid rgba(128,128,128,0.22)', borderRadius: '10px', padding: '0.55rem 0.75rem' }}>
                <summary style={{ cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 }}>
                  Using a USB Cable or Bluetooth Printer Instead?
                </summary>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginTop: '0.6rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                      {savedLanIp ? 'Clear LAN IP or pick USB printer below' : `Active: ${savedWinPrinter || 'Auto-Detect'}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenWinPrinterModal({ resetLock: false })}
                      disabled={loadingWinPrinters}
                      className="reports-action-btn secondary"
                      style={{ padding: '0.3rem 0.6rem', fontSize: '0.74rem' }}
                    >
                      <RefreshCw size={12} className={loadingWinPrinters ? 'spin-slow' : ''} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {winPrinterError && (
                    <div className="receipt-status-banner error">
                      <span>{winPrinterError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSelectWinPrinter('')}
                    className={`reports-action-btn ${!savedWinPrinter && !savedLanIp ? 'rawbt' : 'secondary'}`}
                    style={{ justifyContent: 'space-between', width: '100%', padding: '0.55rem 0.8rem' }}
                  >
                    <span>Auto-Detect USB Printer</span>
                    {!savedWinPrinter && !savedLanIp && <CheckCircle2 size={14} />}
                  </button>

                  {loadingWinPrinters ? (
                    <div style={{ padding: '0.7rem', textAlign: 'center', fontSize: '0.8rem', opacity: 0.75 }}>
                      Scanning installed Windows printers...
                    </div>
                  ) : winPrinters.length === 0 ? (
                    <div style={{ padding: '0.7rem', fontSize: '0.78rem', opacity: 0.75, border: '1px dashed rgba(128,128,128,0.35)', borderRadius: '8px' }}>
                      No Windows USB printers found. Plug in USB cable &amp; install driver, then click Refresh.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '160px', overflowY: 'auto' }}>
                      {winPrinters.map((p) => {
                        const isSelected = !savedLanIp && savedWinPrinter === p.name;
                        return (
                          <button
                            key={p.name}
                            type="button"
                            onClick={() => handleSelectWinPrinter(p.name)}
                            className={`reports-action-btn ${isSelected ? 'rawbt' : 'secondary'}`}
                            style={{ justifyContent: 'space-between', width: '100%', padding: '0.55rem 0.8rem', textAlign: 'left' }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {p.displayName || p.name}{p.isDefault ? ' (Default)' : ''}
                            </span>
                            {isSelected && <CheckCircle2 size={14} />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleBlePrinter}
                    className={`reports-action-btn ${bleReady ? 'rawbt' : 'bluetooth'}`}
                    style={{ justifyContent: 'center', width: '100%' }}
                    id="pos-printer-connect-btn"
                  >
                    <Bluetooth size={13} />
                    <span>{bleReady ? 'BLE Printer Connected (Click to Disconnect)' : 'Pair Bluetooth Thermal Printer'}</span>
                  </button>
                </div>
              </details>
            </div>
          </div>
        </div>
      )}

      {showEpsonSetupModal && (
        <div
          className="receipt-modal-backdrop"
          onClick={handleCloseEpsonSetupModal}
          role="dialog"
          aria-modal="true"
          id="pos-epson-setup-modal"
        >
          <div className="receipt-modal-card pos-payment-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="receipt-modal-head" style={{ textAlign: 'left', padding: '1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700 }}>
                    Connect Windows LAN Printer (EPSON)
                  </h3>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.76rem', opacity: 0.78 }}>
                    Silent 1-click printing inside Chrome (zero System Print popup)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCloseEpsonSetupModal}
                  aria-label="Close EPSON setup"
                  style={{ background: 'rgba(255,255,255,0.12)', color: '#FFF', borderRadius: '8px', padding: '0.35rem', flexShrink: 0 }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div style={{ padding: '1rem 1.25rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.82rem' }}>
              <div style={{ background: '#FAF6F0', padding: '0.75rem 0.9rem', borderRadius: '10px', border: '1px solid #E5D9C5', lineHeight: 1.5 }}>
                <div><strong>1.</strong> Connect the EPSON LAN cable to your <strong>router</strong> (or laptop) &amp; run the Windows helper.</div>
                <div><strong>2.</strong> Click <strong>Scan LAN</strong> (or enter your EPSON IP printed on its rear Status button slip).</div>
                <div><strong>3.</strong> Click <strong>Test EPSON Print</strong>, then turn <strong>Auto-Print: ON</strong>.</div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <a
                  href="/windows-epson-bridge.cmd"
                  download="Mysuru-Express-EPSON-Printer.cmd"
                  className="reports-action-btn secondary"
                  style={{ flex: 1, justifyContent: 'center', textDecoration: 'none', padding: '0.55rem 0.8rem' }}
                  id="pos-download-epson-bridge-btn"
                >
                  <Download size={14} />
                  <span>Download Updated Helper (.cmd)</span>
                </a>

                {isIpSettingsUnlocked ? (
                  <button
                    type="button"
                    onClick={handleScanLanPrinters}
                    disabled={bridgeScanning}
                    className="reports-action-btn rawbt"
                    style={{ justifyContent: 'center', padding: '0.55rem 0.85rem' }}
                    id="pos-scan-lan-btn"
                  >
                    {bridgeScanning ? <Loader2 size={14} className="spin-slow" /> : <RefreshCw size={14} />}
                    <span>{bridgeScanning ? 'Scanning...' : 'Scan LAN'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowIpAuthModal(true)}
                    className="reports-action-btn secondary"
                    style={{ justifyContent: 'center', padding: '0.55rem 0.85rem' }}
                    id="pos-unlock-ip-btn"
                  >
                    <Lock size={14} />
                    <span>Unlock IP (PIN)</span>
                  </button>
                )}
              </div>

              {isIpSettingsUnlocked && scannedIps.length > 0 && (
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {scannedIps.map((ip) => (
                    <button
                      key={ip}
                      type="button"
                      className={`reports-action-btn ${savedLanIp === ip ? 'rawbt' : 'secondary'}`}
                      onClick={() => handleSaveLanIp(ip)}
                    >
                      <span>Select {ip}:9100</span>
                    </button>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                <input
                  type="text"
                  className="pos-note-input"
                  style={{
                    flex: 1,
                    margin: 0,
                    background: isIpSettingsUnlocked ? '#FFF' : '#F3EFE9',
                    color: isIpSettingsUnlocked ? '#1C1917' : '#78716C'
                  }}
                  placeholder="Printer IP (e.g. 192.168.1.51)"
                  value={isIpSettingsUnlocked ? lanIpInput : (savedLanIp || 'Locked — Enter PIN to set IP')}
                  readOnly={!isIpSettingsUnlocked}
                  disabled={!isIpSettingsUnlocked}
                  onChange={(e) => setLanIpInput(e.target.value)}
                  id="pos-epson-lan-ip-input"
                />
                {isIpSettingsUnlocked ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSaveLanIp()}
                      disabled={bridgeChecking}
                      className="reports-action-btn bluetooth"
                      id="pos-save-lan-ip-btn"
                    >
                      <span>Save IP</span>
                    </button>
                    {savedLanIp && (
                      <button
                        type="button"
                        onClick={() => handleSaveLanIp('')}
                        disabled={bridgeChecking}
                        className="reports-action-btn secondary"
                        id="pos-clear-lan-ip-btn"
                      >
                        <span>Clear</span>
                      </button>
                    )}
                  </>
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.73rem', fontWeight: 600, color: '#78716C' }}>
                    <Lock size={12} />
                    <span>Locked</span>
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 600, opacity: 0.85 }}>Paper Roll &amp; Format:</span>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleTogglePaperWidth}
                    className="reports-action-btn secondary"
                    style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}
                    id="pos-paper-width-btn"
                  >
                    <span>Roll: {paperWidth}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeLanRasterMode('gs-l')}
                    className={`reports-action-btn ${lanRasterMode === 'gs-l' ? 'rawbt' : 'secondary'}`}
                    style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}
                    id="pos-raster-epson-btn"
                  >
                    <span>EPSON (TM)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeLanRasterMode('gs-v-0')}
                    className={`reports-action-btn ${lanRasterMode === 'gs-v-0' ? 'rawbt' : 'secondary'}`}
                    style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}
                    id="pos-raster-pos80-btn"
                  >
                    <span>Standard (POS-80)</span>
                  </button>
                </div>
              </div>

              <details style={{ border: '1px solid rgba(128,128,128,0.22)', borderRadius: '10px', padding: '0.5rem 0.7rem' }}>
                <summary style={{ cursor: 'pointer', fontSize: '0.76rem', fontWeight: 600 }}>
                  Other Printers (USB Cable / Bluetooth)
                </summary>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                  {isWebUsbSupported() && (
                    <button
                      type="button"
                      onClick={handleToggleUsbPrinter}
                      className={`reports-action-btn ${usbReady ? 'rawbt' : 'secondary'}`}
                      style={{ flex: 1, justifyContent: 'center' }}
                      id="pos-epson-usb-btn"
                    >
                      <Usb size={13} />
                      <span>{usbReady ? `USB: ${(usbLabel || 'EPSON').slice(0, 12)}` : 'Pair EPSON USB'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleBlePrinter}
                    className={`reports-action-btn ${bleReady ? 'rawbt' : 'bluetooth'}`}
                    style={{ flex: 1, justifyContent: 'center' }}
                    id="pos-printer-connect-btn"
                  >
                    <Bluetooth size={13} />
                    <span>{bleReady ? 'BLE Ready' : 'Pair BLE Printer'}</span>
                  </button>
                </div>
              </details>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleCheckEpsonBridge}
                  disabled={bridgeChecking}
                  className="reports-action-btn secondary"
                  style={{ flex: 1, justifyContent: 'center' }}
                  id="pos-check-epson-bridge-btn"
                >
                  {bridgeChecking ? <Loader2 size={14} className="spin-slow" /> : <RefreshCw size={14} />}
                  <span>Check Helper</span>
                </button>

                <button
                  type="button"
                  onClick={handleTestEpsonPrint}
                  disabled={bridgeChecking || (!bridgePrinterName && !savedLanIp)}
                  className="reports-action-btn rawbt"
                  style={{ flex: 1, justifyContent: 'center' }}
                  id="pos-test-epson-btn"
                >
                  <Printer size={14} />
                  <span>Test EPSON Print</span>
                </button>
              </div>

              {(bridgePrinterName || savedLanIp) && (
                <div className="receipt-status-banner success">
                  <span>
                    Active Counter Target: <strong>{savedLanIp ? `LAN ${savedLanIp}:9100` : bridgePrinterName}</strong> ({paperWidth})
                  </span>
                </div>
              )}

              {bridgeCheckMsg && (
                <div className="receipt-status-banner info">
                  <span>{bridgeCheckMsg}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* COC HD Passcode Modal */}
      <StaffAuthModal
        isOpen={showHdAuthModal}
        expectedPin={HD_PIN}
        title="COC HD Hotel Access"
        subtitle="Hotel-Only Menu • Enter Passcode to Unlock"
        cancelLabel="Cancel"
        onSuccess={handleHdAuthSuccess}
        onCancel={() => setShowHdAuthModal(false)}
      />

      {/* Printer IP Settings PIN Modal */}
      <StaffAuthModal
        isOpen={showIpAuthModal}
        expectedPin={PRINTER_IP_PIN}
        title="Printer IP Settings Lock"
        subtitle="Enter PIN to scan or change the LAN Printer IP"
        cancelLabel="Cancel"
        submitLabel="Unlock IP Settings"
        onSuccess={() => {
          setShowIpAuthModal(false);
          setIsIpSettingsUnlocked(true);
        }}
        onCancel={() => setShowIpAuthModal(false)}
      />
    </div>
  );
}
