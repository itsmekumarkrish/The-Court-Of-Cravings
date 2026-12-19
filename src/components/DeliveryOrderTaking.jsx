import React, { useState, useMemo, useEffect, useRef } from 'react';
import { getOutlets, getOutletById, subscribeToCompanyAndOutlets } from '../services/outletService';
import {
  getMenuOverrides,
  subscribeToMenuOverrides,
  getEffectiveMenu,
  splitCategoriesIntoRows
} from '../services/menuService';
import {
  getLocalDeliveryOrders,
  getLocalDeliveryPriceMap,
  placeLocalDeliveryOrder,
  seedSampleDeliveryOrders,
  setDishDeliveryPrice,
  applyBulkDeliveryMarkup,
  saveLocalDeliveryPriceMap,
  getDishDeliveryPricing,
  deleteLocalDeliveryOrder,
  updateLocalDeliveryOrderStatus,
  clearCompletedDeliveryOrders,
  clearLocalDeliveryOrders,
  computeTodayDeliveryStats,
  subscribeToLocalDelivery
} from '../services/deliverySandboxService';
import {
  printOrderAutomatically,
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
  Search, X, Bluetooth, CheckCircle2, AlertCircle, Loader2, Trash2, Printer,
  Minus, Plus, Usb, RefreshCw, Bike, IndianRupee, ReceiptText, Check, Sparkles,
  Clock, ArrowLeft, ArrowRight, PackageCheck, Flame, BellRing, User, LayoutGrid, Columns3, Settings
} from 'lucide-react';

const DELIVERY_VIEW_MODE_KEY = 'coc_delivery_menu_view_v1';
const getDeliveryAutoPrintKey = (outletId) => `coc_delivery_autoprint_v1_${outletId}`;

const readStoredDeliveryAutoPrint = (outletId) => {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(getDeliveryAutoPrintKey(outletId)) === 'true';
};

const POS_GRID_CLASS = {
  grid: 'grid-mode',
  'grid-6': 'grid-6-mode',
  'grid-8': 'grid-8-mode'
};

function playDeliveryBellSound() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.25);
    });
  } catch {
    // Ignore WebAudio block before user gesture
  }
}

function getSlaTimerMeta(isoStr, nowMs, isDone) {
  if (!isoStr) return { label: '00:00', level: 'ok' };
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(isoStr).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  const label = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  if (isDone) return { label: `${mins}m`, level: 'done' };
  if (mins >= 15) return { label, level: 'danger' };
  if (mins >= 8) return { label, level: 'warn' };
  return { label, level: 'ok' };
}

export default function DeliveryOrderTaking({
  currentRestaurantId = 'mysuru-express'
}) {
  const [menuOverrides, setMenuOverrides] = useState(() => getMenuOverrides());
  const [outlets, setOutlets] = useState(() => getOutlets({ includeInactive: true }));
  const [deliveryOrders, setDeliveryOrders] = useState(() => getLocalDeliveryOrders(currentRestaurantId));
  const [priceMap, setPriceMap] = useState(() => getLocalDeliveryPriceMap(currentRestaurantId));

  // Petpooja Dashboard Mode: 'board' (Online Orders Hub) | 'punch' (Menu Puncher)
  const [activeMode, setActiveMode] = useState('board');
  const [activeStatusTab, setActiveStatusTab] = useState('all'); // 'all' | 'new' | 'preparing' | 'ready' | 'completed' | 'cancelled'
  const [boardLayout, setBoardLayout] = useState('grid'); // 'grid' | 'board'
  const [boardPlatformFilter, setBoardPlatformFilter] = useState('all'); // 'all' | 'swiggy' | 'zomato'
  const [boardSearch, setBoardSearch] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Punch Order Form State
  const [platform, setPlatform] = useState('swiggy'); // 'swiggy' | 'zomato'
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window === 'undefined') return 'list';
    const stored = localStorage.getItem(DELIVERY_VIEW_MODE_KEY);
    return Object.hasOwn(POS_GRID_CLASS, stored) ? stored : 'list';
  });
  const [isMobileViewport, setIsMobileViewport] = useState(() => (
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 680px)').matches : false
  ));
  const effectiveViewMode = isMobileViewport && viewMode === 'grid-8' ? 'grid' : viewMode;

  const [preferredMenuLang] = useMenuLanguage();
  const [cart, setCart] = useState({});
  const [platformOrderId, setPlatformOrderId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [packagingCount, setPackagingCount] = useState(0);
  const [packagingUnit] = useState(10);
  const [orderNotes, setOrderNotes] = useState('');

  // Confirmation / Automatic Slip Modal state
  const [generatedOrder, setGeneratedOrder] = useState(null);
  const [isSlipModalOpen, setIsSlipModalOpen] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printStatus, setPrintStatus] = useState('');
  const [printError, setPrintError] = useState('');
  const [printSuccess, setPrintSuccess] = useState(false);
  const [didPrintReceipt, setDidPrintReceipt] = useState(false);
  const [receiptPreviewOrder, setReceiptPreviewOrder] = useState(null);
  const [boardToast, setBoardToast] = useState('');

  // Price Editor & Hub Settings Modals
  const [isPriceModalOpen, setIsPriceModalOpen] = useState(false);
  const [showHubSettingsModal, setShowHubSettingsModal] = useState(false);
  const [priceSearch, setPriceSearch] = useState('');
  const [bulkPercent, setBulkPercent] = useState('20');
  const [bulkTarget, setBulkTarget] = useState('both');

  // Swiggy & Zomato Printer State (defaults to Counter Printer; optional 2nd printer override)
  const [bleReady, setBleReady] = useState(() => isPersistentBleConnected());
  const [usbReady, setUsbReady] = useState(() => isPersistentUsbConnected('delivery'));
  const [usbLabel, setUsbLabel] = useState(() => (isPersistentUsbConnected('delivery') ? getPersistentUsbLabel('delivery') : ''));
  const [paperWidthOverride, setPaperWidthOverride] = useState(null);
  const [lanRasterOverride, setLanRasterOverride] = useState(null);
  const [lanIpInput, setLanIpInput] = useState(() => getSavedEpsonLanIp(currentRestaurantId, 'delivery', false));
  const [savedDeliveryLanIp, setSavedDeliveryLanIp] = useState(() => getSavedEpsonLanIp(currentRestaurantId, 'delivery', true));
  const [lanScanning, setLanScanning] = useState(false);
  const [lanTesting, setLanTesting] = useState(false);
  const [scannedIps, setScannedIps] = useState([]);
  const [lanStatusMsg, setLanStatusMsg] = useState('');
  const [autoPrintPref, setAutoPrintPref] = useState(() => ({
    outletId: currentRestaurantId,
    enabled: readStoredDeliveryAutoPrint(currentRestaurantId)
  }));
  const [savedWinPrinterPref, setSavedWinPrinterPref] = useState(null);
  const [showDeliveryPrinterModal, setShowDeliveryPrinterModal] = useState(false);
  const [winPrinters, setWinPrinters] = useState([]);
  const [loadingWinPrinters, setLoadingWinPrinters] = useState(false);
  const [winPrinterError, setWinPrinterError] = useState('');
  const isWinApp = isWindowsDesktopApp();

  const seenOrderIdsRef = useRef(new Set(getLocalDeliveryOrders(currentRestaurantId).map(o => o.id)));
  const firebaseHydratedRef = useRef(false);
  const autoPrintEnabledRef = useRef(false);
  const triggerAutoPrintRef = useRef(null);

  useEffect(() => {
    seenOrderIdsRef.current = new Set(getLocalDeliveryOrders(currentRestaurantId).map(o => o.id));
    firebaseHydratedRef.current = false;

    const unsubMenu = subscribeToMenuOverrides((next) => setMenuOverrides(next));
    const unsubOutlets = subscribeToCompanyAndOutlets((nextOutlets) => setOutlets(nextOutlets));
    const unsubDelivery = subscribeToLocalDelivery(currentRestaurantId, ({ orders, priceMap: nextMap, source }) => {
      setDeliveryOrders(orders);
      setPriceMap(nextMap);

      if (source === 'firebase') {
        if (!firebaseHydratedRef.current) {
          orders.forEach(o => { if (o?.id) seenOrderIdsRef.current.add(o.id); });
          firebaseHydratedRef.current = true;
          return;
        }
        const brandNewOrders = orders.filter(
          o => o?.id && !seenOrderIdsRef.current.has(o.id) && o.status === 'new' && !o.isSampleDemo
        );
        orders.forEach(o => { if (o?.id) seenOrderIdsRef.current.add(o.id); });
        if (brandNewOrders.length > 0) {
          playDeliveryBellSound();
          const newest = brandNewOrders[0];
          const platLabel = (newest.platform || newest.orderSource) === 'zomato' ? 'Zomato' : 'Swiggy';
          showToastMsg(`New ${platLabel} Order #${newest.id}!`);
          if (autoPrintEnabledRef.current && triggerAutoPrintRef.current) {
            triggerAutoPrintRef.current(newest, { toastOnly: true });
          }
        }
      }
    });
    return () => {
      unsubMenu();
      unsubOutlets();
      unsubDelivery();
    };
  }, [currentRestaurantId]);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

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
      if (active && label) setBleReady(true);
    });
    reconnectSavedUsbPrinter('delivery').then(async (label) => {
      if (active && label) {
        setUsbReady(true);
        setUsbLabel(label);
        return;
      }
      const counterUsb = await reconnectSavedUsbPrinter('counter');
      if (active && counterUsb) {
        setUsbReady(true);
        setUsbLabel(counterUsb);
      }
    });
    return () => { active = false; };
  }, []);

  const restaurant = useMemo(() => {
    return outlets.find(o => o.id === currentRestaurantId) || getOutletById(currentRestaurantId);
  }, [outlets, currentRestaurantId]);

  const supportsKannada = isKannadaSupportedOutlet(restaurant?.id);
  const menuLang = supportsKannada ? preferredMenuLang : 'en';
  const ui = getMenuUi(menuLang);
  const isSwiggy = platform === 'swiggy';
  const platformLabel = isSwiggy ? 'SWIGGY ORDER' : 'ZOMATO ORDER';

  const paperWidth =
    paperWidthOverride && paperWidthOverride.outletId === restaurant.id
      ? paperWidthOverride.width
      : getPrinterPaperWidth(restaurant.id, 'delivery');

  const lanRasterMode =
    lanRasterOverride && lanRasterOverride.outletId === restaurant.id
      ? lanRasterOverride.mode
      : getLanRasterMode(restaurant.id, 'delivery');

  const savedDedicatedLanIp = getSavedEpsonLanIp(restaurant.id, 'delivery', false);
  const savedDedicatedWinPrinter =
    savedWinPrinterPref && savedWinPrinterPref.outletId === restaurant.id
      ? savedWinPrinterPref.name
      : getSavedWindowsPrinter(restaurant.id, 'delivery', false);

  const savedDeliveryWinPrinter = getSavedWindowsPrinter(restaurant.id, 'delivery', true);
  const counterPrinterName = getSavedWindowsPrinter(restaurant.id, 'counter');
  const counterLanIp = getSavedEpsonLanIp(restaurant.id, 'counter');
  const effectiveDeliveryLanIp = savedDeliveryLanIp || counterLanIp || '';
  const isUsingCounterFallback = !savedDedicatedLanIp && !savedDedicatedWinPrinter;

  const handleSetViewMode = (mode) => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem(DELIVERY_VIEW_MODE_KEY, mode);
    }
  };

  const handleTogglePaperWidth = () => {
    const nextWidth = paperWidth === '80mm' ? '58mm' : '80mm';
    setPrinterPaperWidth(restaurant.id, nextWidth, 'delivery');
    setPaperWidthOverride({ outletId: restaurant.id, width: nextWidth });
  };

  const handleChangeLanRasterMode = (mode) => {
    const saved = setLanRasterMode(restaurant.id, mode, 'delivery');
    setLanRasterOverride({ outletId: restaurant.id, mode: saved });
  };

  const effectiveMenu = useMemo(() => {
    return getEffectiveMenu('regular', {
      includeOutOfStock: false,
      overrides: menuOverrides,
      outletId: restaurant.id
    });
  }, [menuOverrides, restaurant.id]);

  const activeCategories = effectiveMenu.categories;
  const activeIcons = effectiveMenu.categoryIcons;
  const rawDishes = effectiveMenu.items;

  const pricedDishes = useMemo(() => {
    return rawDishes.map(dish => {
      const pricing = getDishDeliveryPricing(dish, platform, priceMap);
      return {
        ...dish,
        counterPrice: pricing.counterPrice,
        price: pricing.price,
        hasCustomPrice: pricing.hasCustomPrice
      };
    });
  }, [rawDishes, platform, priceMap]);

  const customPriceCount = useMemo(() => {
    return Object.keys(priceMap || {}).length;
  }, [priceMap]);

  const filteredDishes = useMemo(() => {
    return pricedDishes.filter(dish => {
      if (selectedCategory !== 'ALL' && dish.category !== selectedCategory) return false;
      if (searchQuery.trim() && !matchesDishSearch(dish, searchQuery, supportsKannada)) {
        return false;
      }
      return true;
    });
  }, [pricedDishes, selectedCategory, searchQuery, supportsKannada]);

  const dishesByCategory = useMemo(() => {
    const groups = {};
    if (selectedCategory === 'ALL') {
      activeCategories.forEach(cat => {
        const matching = filteredDishes.filter(d => d.category === cat);
        if (matching.length > 0) groups[cat] = matching;
      });
    } else if (filteredDishes.length > 0) {
      groups[selectedCategory] = filteredDishes;
    }
    return groups;
  }, [filteredDishes, selectedCategory, activeCategories]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .map(([dishId, quantity]) => {
        const dish = pricedDishes.find(d => d.id === dishId);
        if (!dish || quantity <= 0) return null;
        return {
          id: dish.id,
          name: dish.name,
          displayName: getLocalizedDishName(dish, menuLang),
          price: dish.price,
          counterPrice: dish.counterPrice,
          quantity
        };
      })
      .filter(Boolean);
  }, [cart, pricedDishes, menuLang]);

  const totalItemsCount = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [cartItems]);

  const itemsSubtotal = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }, [cartItems]);

  const packagingTotal = packagingCount * packagingUnit;
  const grandTotal = itemsSubtotal + packagingTotal;

  // Today's local Swiggy vs Zomato summary
  const todayStats = useMemo(() => {
    return computeTodayDeliveryStats(deliveryOrders);
  }, [deliveryOrders]);

  const hasSampleOrders = useMemo(() => {
    return deliveryOrders.some(o => o.isSampleDemo);
  }, [deliveryOrders]);

  const filteredBoardOrders = useMemo(() => {
    const q = boardSearch.trim().toLowerCase();
    return deliveryOrders.filter(ord => {
      const ordPlatform = (ord.platform || ord.orderSource || 'swiggy').toLowerCase();
      if (boardPlatformFilter !== 'all' && ordPlatform !== boardPlatformFilter) return false;
      if (!q) return true;
      const inId = String(ord.id || '').toLowerCase().includes(q);
      const inPlatformId = String(ord.platformOrderId || '').toLowerCase().includes(q);
      const inCust = String(ord.customerName || '').toLowerCase().includes(q);
      const inNote = String(ord.notes || '').toLowerCase().includes(q);
      const inItems = (ord.items || []).some(i => String(i.name || '').toLowerCase().includes(q));
      return inId || inPlatformId || inCust || inNote || inItems;
    });
  }, [deliveryOrders, boardPlatformFilter, boardSearch]);

  const pipelineColumns = useMemo(() => {
    const newOrders = [];
    const preparing = [];
    const ready = [];
    const completed = [];
    const cancelled = [];

    filteredBoardOrders.forEach(ord => {
      if (ord.status === 'new') {
        newOrders.push(ord);
      } else if (ord.status === 'ready') {
        ready.push(ord);
      } else if (ord.status === 'completed') {
        completed.push(ord);
      } else if (ord.status === 'cancelled') {
        cancelled.push(ord);
      } else {
        preparing.push(ord);
      }
    });

    const active = [...newOrders, ...preparing, ...ready];
    return { newOrders, preparing, ready, completed, cancelled, active };
  }, [filteredBoardOrders]);

  const activeTabOrders = useMemo(() => {
    if (activeStatusTab === 'new') return pipelineColumns.newOrders;
    if (activeStatusTab === 'preparing') return pipelineColumns.preparing;
    if (activeStatusTab === 'ready') return pipelineColumns.ready;
    if (activeStatusTab === 'completed') return pipelineColumns.completed;
    if (activeStatusTab === 'cancelled') return pipelineColumns.cancelled;
    return pipelineColumns.active;
  }, [activeStatusTab, pipelineColumns]);

  const showToastMsg = (msg) => {
    setBoardToast(msg);
    setTimeout(() => setBoardToast(''), 3200);
  };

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

  const autoPrintEnabled =
    autoPrintPref.outletId === restaurant.id
      ? autoPrintPref.enabled
      : readStoredDeliveryAutoPrint(restaurant.id);

  const handleToggleAutoPrint = () => {
    const next = !autoPrintEnabled;
    if (typeof window !== 'undefined') {
      localStorage.setItem(getDeliveryAutoPrintKey(restaurant.id), next ? 'true' : 'false');
    }
    setAutoPrintPref({ outletId: restaurant.id, enabled: next });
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
    if (isPersistentUsbConnected('delivery')) {
      disconnectPersistentUsbPrinter('delivery');
      setUsbReady(false);
      setUsbLabel('');
      return;
    }
    try {
      setPrintError('');
      const label = await connectPersistentUsbPrinter('delivery');
      setUsbReady(true);
      setUsbLabel(label || 'Delivery USB');
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        setPrintError(err?.message || 'Could not connect Swiggy / Zomato USB printer.');
      }
    }
  };

  const handleOpenPrinterModal = async () => {
    setShowDeliveryPrinterModal(true);
    setLanStatusMsg('');
    if (isWinApp) {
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
    }
  };

  const handleUseCounterPrinter = () => {
    setSavedEpsonLanIp(restaurant.id, '', 'delivery');
    setSavedWindowsPrinter(restaurant.id, '', 'delivery');
    setSavedWinPrinterPref({ outletId: restaurant.id, name: '' });
    setLanIpInput('');
    setSavedDeliveryLanIp(counterLanIp || '');
    setLanStatusMsg(
      counterLanIp
        ? `Using Counter Printer (${counterLanIp}:9100).`
        : counterPrinterName
          ? `Using Counter Printer (${counterPrinterName}).`
          : 'Using default Counter Printer.'
    );
  };

  const handleSelectWinPrinter = (printerName) => {
    setSavedEpsonLanIp(restaurant.id, '', 'delivery');
    setLanIpInput('');
    setSavedWindowsPrinter(restaurant.id, printerName, 'delivery');
    setSavedWinPrinterPref({ outletId: restaurant.id, name: printerName });
    setSavedDeliveryLanIp(printerName ? '' : (counterLanIp || ''));
    setShowDeliveryPrinterModal(false);
  };

  const handleScanDeliveryLan = async () => {
    setLanScanning(true);
    setLanStatusMsg('');
    try {
      const ips = await scanWindowsBridgeLanPrinters();
      setScannedIps(ips);
      if (ips.length === 0) {
        setLanStatusMsg('No Port 9100 printer found on router LAN.');
      } else {
        setLanStatusMsg(`Found ${ips.length} LAN printer(s). Pick any printer below (including Counter EPSON).`);
      }
    } catch (err) {
      setLanStatusMsg(err?.message || (isWinApp ? 'Could not scan LAN.' : 'Start Windows helper (.cmd) first to scan LAN.'));
    } finally {
      setLanScanning(false);
    }
  };

  const handleSaveDeliveryLanIp = async (ipOverride = null) => {
    const rawVal = String(ipOverride !== null ? ipOverride : lanIpInput).trim();
    if (!rawVal) {
      setSavedEpsonLanIp(restaurant.id, '', 'delivery');
      setSavedDeliveryLanIp(counterLanIp || '');
      setLanIpInput('');
      setLanStatusMsg(
        counterLanIp
          ? `Cleared override — using Counter Printer (${counterLanIp}:9100).`
          : 'Cleared custom LAN override.'
      );
      return;
    }
    const clean = normalizeLanIpInput(rawVal);
    if (!clean) {
      setLanStatusMsg('Enter a valid IP (e.g. 192.168.1.51).');
      return;
    }
    setLanTesting(true);
    setLanStatusMsg('');
    try {
      const ok = await testWindowsBridgeLanIp(clean);
      setSavedEpsonLanIp(restaurant.id, clean, 'delivery');
      setSavedDeliveryLanIp(clean);
      setLanIpInput(clean);
      setPrinterPaperWidth(restaurant.id, '80mm', 'delivery');
      setPaperWidthOverride({ outletId: restaurant.id, width: '80mm' });
      setLanStatusMsg(
        ok
          ? `Connected to LAN ${clean}:9100 (80mm)!`
          : `Saved LAN IP ${clean} (port 9100 did not reply yet — check cable or test print).`
      );
    } catch {
      setSavedEpsonLanIp(restaurant.id, clean, 'delivery');
      setSavedDeliveryLanIp(clean);
      setLanStatusMsg(`Saved LAN IP ${clean}.`);
    } finally {
      setLanTesting(false);
    }
  };

  const handleTestDeliveryPrint = async () => {
    setLanTesting(true);
    setLanStatusMsg('');
    try {
      const targetIp = normalizeLanIpInput(lanIpInput) || effectiveDeliveryLanIp;
      const sampleOrder = {
        id: 'SWG-TEST',
        platform: 'swiggy',
        orderSource: 'swiggy',
        orderType: 'delivery',
        platformOrderId: 'TEST-101',
        createdAt: new Date().toISOString(),
        items: [{ name: 'Swiggy/Zomato Printer Test', price: 1, quantity: 1 }],
        subtotalAmount: 1,
        discountAmount: 0,
        totalAmount: 1,
        notes: 'Swiggy & Zomato Print Test'
      };
      const msg = targetIp
        ? await printViaWindowsBridge(sampleOrder, restaurant, () => {}, '', targetIp)
        : await printOrderAutomatically(sampleOrder, restaurant, () => {});
      setLanStatusMsg(msg);
    } catch (err) {
      setLanStatusMsg(err?.message || 'Test print failed.');
    } finally {
      setLanTesting(false);
    }
  };

  const triggerAutomaticPrint = async (order, { forceSelectSerial = false, toastOnly = false } = {}) => {
    if (!toastOnly) {
      setPrintError('');
      setPrintSuccess(false);
      setIsPrinting(true);
      setPrintStatus('Printing delivery slip...');
    }
    let guardTimer = null;
    try {
      const printPromise = printOrderAutomatically(
        order,
        restaurant,
        (status) => { if (!toastOnly) setPrintStatus(status); },
        { forceSelectSerial }
      );
      const guardPromise = new Promise((_, reject) => {
        guardTimer = setTimeout(() => {
          reject(new Error('Delivery printer timed out. Check printer connection.'));
        }, 28000);
      });
      const msg = await Promise.race([printPromise, guardPromise]);
      setBleReady(isPersistentBleConnected());
      if (toastOnly) {
        showToastMsg(typeof msg === 'string' ? msg : `Printed #${order.id}!`);
      } else {
        setDidPrintReceipt(true);
        setPrintSuccess(true);
        setPrintStatus(typeof msg === 'string' ? msg : 'Delivery Slip Printed!');
      }
    } catch (err) {
      setBleReady(isPersistentBleConnected());
      const errMsg = err?.message || 'Printer not connected. Slip saved locally.';
      if (toastOnly) {
        showToastMsg(errMsg);
      } else {
        setPrintStatus('');
        setPrintError(errMsg);
      }
    } finally {
      if (guardTimer) clearTimeout(guardTimer);
      if (!toastOnly) setIsPrinting(false);
    }
  };

  const handleAcceptAndPrintNewOrder = async (ord) => {
    updateLocalDeliveryOrderStatus(ord.id, 'preparing', restaurant.id);
    if (autoPrintEnabled) {
      await triggerAutomaticPrint({ ...ord, status: 'preparing' }, { toastOnly: true });
    } else {
      showToastMsg(`Accepted #${ord.id} → Moved to Preparing`);
    }
  };

  const handleCreateAggregatorSlip = async () => {
    if (totalItemsCount === 0) return;
    const englishItems = cartItems.map(({ id, name, price, quantity }) => ({
      id,
      name,
      price,
      quantity
    }));
    const finalItems = packagingCount > 0
      ? [
          ...englishItems,
          {
            id: 'delivery-packaging',
            name: 'Packaging Box',
            price: packagingUnit,
            quantity: packagingCount
          }
        ]
      : englishItems;

    const newOrder = placeLocalDeliveryOrder({
      restaurantId: restaurant.id,
      platform,
      platformOrderId,
      customerName,
      items: finalItems,
      totalAmount: grandTotal,
      subtotalAmount: grandTotal,
      packagingCount,
      packagingCharge: packagingTotal,
      notes: orderNotes,
      status: 'preparing'
    });

    setGeneratedOrder(newOrder);
    setCart({});
    setPlatformOrderId('');
    setCustomerName('');
    setPackagingCount(0);
    setOrderNotes('');
    setPrintStatus('');
    setPrintError('');
    setPrintSuccess(false);
    setDidPrintReceipt(false);
    setIsSlipModalOpen(true);

    if (autoPrintEnabled) {
      await triggerAutomaticPrint(newOrder);
    } else {
      setPrintSuccess(true);
      setPrintStatus(`${platformLabel} #${newOrder.id} added to Preparing`);
    }
  };

  const handleCloseSlipModal = (returnToBoard = false) => {
    setIsSlipModalOpen(false);
    setGeneratedOrder(null);
    setPrintStatus('');
    setPrintError('');
    setPrintSuccess(false);
    setDidPrintReceipt(false);
    if (returnToBoard) {
      setActiveMode('board');
    }
  };

  const filteredPriceDishes = useMemo(() => {
    if (!priceSearch.trim()) return rawDishes;
    return rawDishes.filter(d => matchesDishSearch(d, priceSearch, supportsKannada));
  }, [rawDishes, priceSearch, supportsKannada]);

  autoPrintEnabledRef.current = autoPrintEnabled;
  triggerAutoPrintRef.current = triggerAutomaticPrint;

  const deliveryPrinterButtonLabel = useMemo(() => {
    if (effectiveDeliveryLanIp) {
      return isUsingCounterFallback ? `LAN: ${effectiveDeliveryLanIp}` : `KOT: ${effectiveDeliveryLanIp}`;
    }
    if (savedDeliveryWinPrinter) return `KOT: ${savedDeliveryWinPrinter.slice(0, 12)}`;
    if (usbReady) return `KOT: ${(usbLabel || 'USB').slice(0, 11)}`;
    if (bleReady) return 'KOT: BLE Ready';
    return 'Printer';
  }, [effectiveDeliveryLanIp, isUsingCounterFallback, savedDeliveryWinPrinter, usbReady, usbLabel, bleReady]);

  const hasAnyDeliveryPrinter = Boolean(effectiveDeliveryLanIp || savedDeliveryWinPrinter || usbReady || bleReady);

  const renderPetpoojaCard = (ord) => {
    const isSwiggyOrd = (ord.platform || ord.orderSource) === 'swiggy';
    const isDone = ord.status === 'completed' || ord.status === 'cancelled';
    const sla = getSlaTimerMeta(ord.createdAt, nowTick, isDone);
    const createdClock = ord.createdAt
      ? new Date(ord.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
      : '';

    return (
      <article
        key={ord.id}
        className={`pp-order-card ${isSwiggyOrd ? 'swiggy' : 'zomato'} status-${ord.status || 'preparing'}`}
        data-order-id={ord.id}
      >
        {/* Petpooja Signature Colored Header Bar */}
        <header className={`pp-card-header ${isSwiggyOrd ? 'swiggy' : 'zomato'}`}>
          <div className="pp-card-head-left">
            <span className="pp-platform-tag">{isSwiggyOrd ? 'SWIGGY' : 'ZOMATO'}</span>
            <strong className="pp-order-ref">
              {ord.platformOrderId ? `#${ord.platformOrderId.replace(/^#/, '')}` : `#${ord.id}`}
            </strong>
          </div>

          <span className={`pp-sla-badge level-${sla.level}`} title="Elapsed preparation SLA timer">
            <Clock size={11} />
            <span>{sla.label}</span>
          </span>
        </header>

        {/* Customer + Token + Prepaid Meta Strip */}
        <div className="pp-card-meta">
          <div className="pp-customer-row">
            <span className="pp-customer-name">
              <User size={12} />
              <span>{ord.customerName || (isSwiggyOrd ? 'Swiggy Delivery' : 'Zomato Delivery')}</span>
            </span>
            <span className="pp-token-chip">KOT {ord.id}</span>
          </div>

          <div className="pp-submeta-row">
            <span className="pp-prepaid-pill">PREPAID ONLINE</span>
            <span className="pp-time-txt">{createdClock}</span>
          </div>
        </div>

        {/* Itemized Order Table */}
        <div className="pp-card-items">
          {(ord.items || []).map((item, idx) => (
            <div key={`${item.id || item.name}-${idx}`} className="pp-item-row">
              <span className="pp-item-qty">{item.quantity} ×</span>
              <span className="pp-item-name">{item.name}</span>
              <span className="pp-item-price">{restaurant.currency}{(Number(item.price) || 0) * (Number(item.quantity) || 0)}</span>
            </div>
          ))}
        </div>

        {ord.notes && (
          <div className="pp-note-box">
            <strong>Instruction:</strong> {ord.notes}
          </div>
        )}

        {/* Total Strip + Petpooja Action Footer */}
        <div className="pp-card-footer">
          <div className="pp-total-strip">
            <span>Bill Total</span>
            <strong>{restaurant.currency}{ord.totalAmount}</strong>
          </div>

          <div className="pp-actions-row">
            {ord.status === 'new' ? (
              <>
                <button
                  type="button"
                  onClick={() => updateLocalDeliveryOrderStatus(ord.id, 'cancelled', restaurant.id)}
                  className="pp-btn reject"
                  title="Reject / Cancel order"
                >
                  <X size={13} />
                  <span>Reject</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAcceptAndPrintNewOrder(ord)}
                  className="pp-btn accept"
                >
                  <Check size={13} />
                  <span>Accept &amp; KOT</span>
                </button>
              </>
            ) : (
              <>
                <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() => triggerAutomaticPrint(ord, { toastOnly: true })}
                    className="pp-icon-btn"
                    title="Print KOT"
                  >
                    <Printer size={13} />
                    <span>KOT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptPreviewOrder(ord)}
                    className="pp-icon-btn"
                    title="View Bill / Slip"
                  >
                    <ReceiptText size={13} />
                    <span>Bill</span>
                  </button>
                  {(ord.status === 'completed' || ord.status === 'cancelled') && (
                    <button
                      type="button"
                      onClick={() => deleteLocalDeliveryOrder(ord.id, restaurant.id)}
                      className="pp-icon-btn danger"
                      title="Delete order"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>

                {(!ord.status || ord.status === 'preparing') && (
                  <button
                    type="button"
                    onClick={() => updateLocalDeliveryOrderStatus(ord.id, 'ready', restaurant.id)}
                    className="pp-btn ready"
                  >
                    <span>Food Ready</span>
                    <ArrowRight size={13} />
                  </button>
                )}

                {ord.status === 'ready' && (
                  <button
                    type="button"
                    onClick={() => updateLocalDeliveryOrderStatus(ord.id, 'completed', restaurant.id)}
                    className="pp-btn dispatch"
                  >
                    <PackageCheck size={13} />
                    <span>Picked Up</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className={`pos-page-wrapper delivery-page-wrapper platform-${platform}`}>
      {/* Compact Punch Mode Toolbar (only visible when punching an order) */}
      {activeMode === 'punch' && (
        <div className="reports-toolbar-card pos-toolbar-card delivery-toolbar-card no-print" style={{ padding: '0.65rem 0.9rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setActiveMode('board')}
              className="reports-action-btn rawbt"
              id="delivery-back-board-btn"
            >
              <ArrowLeft size={13} />
              <span>Order Hub ({todayStats.newCount + todayStats.preparingCount + todayStats.readyCount})</span>
            </button>
          </div>

          <div className="reports-toolbar-actions">
            {supportsKannada && <MenuLanguageToggle idPrefix="delivery" />}

            <button
              type="button"
              onClick={() => setIsPriceModalOpen(true)}
              className="reports-action-btn secondary"
              id="delivery-edit-prices-btn"
            >
              <IndianRupee size={13} />
              <span>Menu Prices ({customPriceCount})</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={autoPrintEnabled}
              onClick={handleToggleAutoPrint}
              className={`reports-action-btn ${autoPrintEnabled ? 'rawbt' : 'secondary'}`}
              id="delivery-autoprint-toggle-btn"
            >
              <Printer size={13} />
              <span>{autoPrintEnabled ? 'Auto-Print: ON' : 'Auto-Print: OFF'}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenPrinterModal}
              className={`reports-action-btn ${hasAnyDeliveryPrinter ? 'rawbt' : 'bluetooth'}`}
              id="delivery-usb-printer-btn"
            >
              <Printer size={13} />
              <span>{deliveryPrinterButtonLabel}</span>
            </button>
          </div>
        </div>
      )}

      {boardToast && (
        <div className="receipt-status-banner success no-print" style={{ marginBottom: '0.75rem' }}>
          <CheckCircle2 size={15} />
          <span>{boardToast}</span>
        </div>
      )}

      {activeMode === 'board' ? (
        /* ==================================================================
           PETPOOJA ONLINE ORDERS DASHBOARD
           ================================================================== */
        <div className="pp-dashboard-shell">
          {/* Row 1: Aggregator Store Summary Strip */}
          <div className="pp-store-strip">
            <div className={`pp-store-card swiggy ${boardPlatformFilter === 'swiggy' ? 'selected' : ''}`}>
              <button
                type="button"
                className="pp-store-info"
                onClick={() => setBoardPlatformFilter(prev => prev === 'swiggy' ? 'all' : 'swiggy')}
              >
                <div className="pp-store-head">
                  <span className="pp-live-dot swiggy" />
                  <strong>SWIGGY</strong>
                  <span className="pp-status-pill">ONLINE</span>
                </div>
                <div className="pp-store-metrics">
                  <strong>{restaurant.currency}{todayStats.swiggyTotal}</strong>
                  <span>{todayStats.swiggyCount} orders today</span>
                </div>
              </button>
              <button
                type="button"
                className="pp-quick-punch-pill swiggy"
                onClick={() => { setPlatform('swiggy'); setActiveMode('punch'); }}
                id="strip-punch-swiggy-btn"
              >
                <Plus size={13} />
                <span>Punch Swiggy</span>
              </button>
            </div>

            <div className={`pp-store-card zomato ${boardPlatformFilter === 'zomato' ? 'selected' : ''}`}>
              <button
                type="button"
                className="pp-store-info"
                onClick={() => setBoardPlatformFilter(prev => prev === 'zomato' ? 'all' : 'zomato')}
              >
                <div className="pp-store-head">
                  <span className="pp-live-dot zomato" />
                  <strong>ZOMATO</strong>
                  <span className="pp-status-pill">ONLINE</span>
                </div>
                <div className="pp-store-metrics">
                  <strong>{restaurant.currency}{todayStats.zomatoTotal}</strong>
                  <span>{todayStats.zomatoCount} orders today</span>
                </div>
              </button>
              <button
                type="button"
                className="pp-quick-punch-pill zomato"
                onClick={() => { setPlatform('zomato'); setActiveMode('punch'); }}
                id="strip-punch-zomato-btn"
              >
                <Plus size={13} />
                <span>Punch Zomato</span>
              </button>
            </div>

            <div className={`pp-store-card summary ${boardPlatformFilter === 'all' ? 'selected' : ''}`}>
              <button
                type="button"
                className="pp-store-info"
                onClick={() => setBoardPlatformFilter('all')}
                title="Show all Swiggy & Zomato orders"
              >
                <div className="pp-store-head">
                  <strong>TOTAL ONLINE TODAY</strong>
                  <span className="pp-status-pill dark">{todayStats.todayCount} orders</span>
                </div>
                <div className="pp-store-metrics">
                  <strong>{restaurant.currency}{todayStats.totalRevenue}</strong>
                  <span>Packaging: {restaurant.currency}{todayStats.packagingTotal}</span>
                </div>
              </button>
              <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={handleOpenPrinterModal}
                  className={`reports-action-btn ${hasAnyDeliveryPrinter ? 'rawbt' : 'bluetooth'}`}
                  style={{ fontSize: '0.72rem', padding: '0.38rem 0.65rem' }}
                  title="Configure Swiggy & Zomato Printer (uses Counter Printer by default)"
                  id="delivery-usb-printer-btn"
                >
                  <Printer size={12} />
                  <span>{hasAnyDeliveryPrinter ? deliveryPrinterButtonLabel : 'Printer'}</span>
                </button>
                <button
                  type="button"
                  className="reports-action-btn secondary"
                  style={{ fontSize: '0.75rem', padding: '0.38rem 0.52rem' }}
                  onClick={() => setShowHubSettingsModal(true)}
                  title="Menu Prices, Language & Auto-Print Settings"
                  aria-label="Order Hub Settings"
                  id="delivery-settings-btn"
                >
                  <Settings size={14} />
                </button>
              </div>
            </div>
          </div>

          {/* Row 2: Petpooja Lifecycle Tabs + Search + Layout Toggle */}
          <div className="pp-controls-bar">
            <div className="pp-lifecycle-tabs" role="tablist">
              {[
                { key: 'all', label: 'All Active', count: pipelineColumns.active.length },
                { key: 'new', label: 'New', count: pipelineColumns.newOrders.length, icon: BellRing },
                { key: 'preparing', label: 'Preparing', count: pipelineColumns.preparing.length, icon: Flame },
                { key: 'ready', label: 'Food Ready', count: pipelineColumns.ready.length, icon: PackageCheck },
                { key: 'completed', label: 'Dispatched', count: pipelineColumns.completed.length },
                { key: 'cancelled', label: 'Cancelled', count: pipelineColumns.cancelled.length }
              ].map((tab) => {
                const TabIcon = tab.icon;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeStatusTab === tab.key}
                    className={`pp-tab-btn tab-${tab.key} ${activeStatusTab === tab.key ? 'active' : ''}`}
                    onClick={() => setActiveStatusTab(tab.key)}
                    id={`pp-tab-${tab.key}`}
                  >
                    {TabIcon && <TabIcon size={13} />}
                    <span>{tab.label}</span>
                    <span className="pp-tab-count">{tab.count}</span>
                  </button>
                );
              })}
            </div>

            <div className="pp-controls-right">
              <div className="search-box pp-search-box">
                <Search className="search-icon-left" size={14} />
                <input
                  type="text"
                  className="search-input pp-search-input"
                  placeholder="Search ID or dish..."
                  value={boardSearch}
                  onChange={(e) => setBoardSearch(e.target.value)}
                  id="petpooja-board-search-input"
                />
                {boardSearch && (
                  <button
                    type="button"
                    onClick={() => setBoardSearch('')}
                    className="pp-search-clear"
                    aria-label="Clear search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {activeStatusTab === 'all' && !isMobileViewport && (
                <div className="pp-layout-toggle">
                  <button
                    type="button"
                    className={`pp-layout-btn ${boardLayout === 'grid' ? 'active' : ''}`}
                    onClick={() => setBoardLayout('grid')}
                    title="Card Grid View"
                  >
                    <LayoutGrid size={14} />
                  </button>
                  <button
                    type="button"
                    className={`pp-layout-btn ${boardLayout === 'board' ? 'active' : ''}`}
                    onClick={() => setBoardLayout('board')}
                    title="3-Column Pipeline Board"
                  >
                    <Columns3 size={14} />
                  </button>
                </div>
              )}

              {activeStatusTab === 'completed' && pipelineColumns.completed.length > 0 && (
                <button
                  type="button"
                  onClick={() => clearCompletedDeliveryOrders(restaurant.id)}
                  className="reports-action-btn secondary"
                  style={{ padding: '0.4rem 0.7rem', fontSize: '0.74rem' }}
                >
                  <Trash2 size={12} />
                  <span>Clear Dispatched</span>
                </button>
              )}
            </div>
          </div>

          {/* Row 3: Live Orders Grid or 3-Column Petpooja Pipeline */}
          {activeStatusTab === 'all' && boardLayout === 'board' ? (
            <div className="petpooja-kanban-grid">
              <section className="petpooja-kanban-col mobile-visible">
                <header className="petpooja-col-head preparing">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Flame size={15} />
                    <strong>New &amp; Preparing</strong>
                  </div>
                  <span className="petpooja-col-count">{pipelineColumns.newOrders.length + pipelineColumns.preparing.length}</span>
                </header>
                <div className="petpooja-col-body">
                  {pipelineColumns.newOrders.length + pipelineColumns.preparing.length === 0 ? (
                    <div className="petpooja-col-empty">
                      No pending orders. Click <strong>Punch Order</strong> or <strong>Demo Orders</strong> above.
                    </div>
                  ) : (
                    [...pipelineColumns.newOrders, ...pipelineColumns.preparing].map(renderPetpoojaCard)
                  )}
                </div>
              </section>

              <section className="petpooja-kanban-col mobile-visible">
                <header className="petpooja-col-head ready">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <PackageCheck size={15} />
                    <strong>Food Ready (Rider)</strong>
                  </div>
                  <span className="petpooja-col-count">{pipelineColumns.ready.length}</span>
                </header>
                <div className="petpooja-col-body">
                  {pipelineColumns.ready.length === 0 ? (
                    <div className="petpooja-col-empty">Marked Food Ready orders appear here</div>
                  ) : (
                    pipelineColumns.ready.map(renderPetpoojaCard)
                  )}
                </div>
              </section>

              <section className="petpooja-kanban-col mobile-visible">
                <header className="petpooja-col-head completed">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <CheckCircle2 size={15} />
                    <strong>Dispatched Today</strong>
                  </div>
                  <span className="petpooja-col-count">{pipelineColumns.completed.length}</span>
                </header>
                <div className="petpooja-col-body">
                  {pipelineColumns.completed.length === 0 ? (
                    <div className="petpooja-col-empty">Picked up rider orders appear here</div>
                  ) : (
                    pipelineColumns.completed.map(renderPetpoojaCard)
                  )}
                </div>
              </section>
            </div>
          ) : activeTabOrders.length === 0 ? (
            <div className="pp-grid-empty">
              <Bike size={30} color="#EA580C" />
              <h3>
                {activeStatusTab === 'all'
                  ? 'Waiting for Online Orders'
                  : `No orders in "${activeStatusTab.toUpperCase()}"`}
              </h3>
              <p>
                Click <strong>Punch Swiggy</strong> / <strong>Punch Zomato</strong> when a tablet order rings, or click <strong>Demo Orders</strong> to preview the Petpooja card workflow.
              </p>
              <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  onClick={() => { setPlatform('swiggy'); setActiveMode('punch'); }}
                  className="delivery-platform-btn swiggy active"
                  id="empty-punch-swiggy-btn"
                >
                  <Plus size={15} />
                  <span>Punch Swiggy Order</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setPlatform('zomato'); setActiveMode('punch'); }}
                  className="delivery-platform-btn zomato active"
                  id="empty-punch-zomato-btn"
                >
                  <Plus size={15} />
                  <span>Punch Zomato Order</span>
                </button>
                <button
                  type="button"
                  onClick={() => seedSampleDeliveryOrders(restaurant.id)}
                  className="reports-action-btn secondary"
                  style={{ padding: '0.5rem 0.9rem' }}
                >
                  <Sparkles size={14} />
                  <span>Load Demo Orders</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="pp-cards-grid">
              {activeTabOrders.map(renderPetpoojaCard)}
            </div>
          )}
        </div>
      ) : (
        /* ==================================================================
           PUNCH ORDER WORKSPACE (Swiggy / Zomato Priced Menu + Instant Slip)
           ================================================================== */
        <>
          <div className="pos-workspace">
            <div className="pos-menu-pane">
              <div className="pos-menu-controls">
                <div className="delivery-platform-strip">
                  <div className="delivery-platform-pills" role="tablist" aria-label="Aggregator Platform">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isSwiggy}
                      className={`delivery-platform-btn swiggy ${isSwiggy ? 'active' : ''}`}
                      onClick={() => setPlatform('swiggy')}
                      id="delivery-tab-swiggy"
                    >
                      <span className="platform-dot swiggy" />
                      <span>Swiggy</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!isSwiggy}
                      className={`delivery-platform-btn zomato ${!isSwiggy ? 'active' : ''}`}
                      onClick={() => setPlatform('zomato')}
                      id="delivery-tab-zomato"
                    >
                      <span className="platform-dot zomato" />
                      <span>Zomato</span>
                    </button>
                  </div>

                  <div className="delivery-today-mini-stats">
                    <span className="mini-stat swiggy">
                      Swiggy: <strong>{todayStats.swiggyCount}</strong> ({restaurant.currency}{todayStats.swiggyTotal})
                    </span>
                    <span className="mini-stat zomato">
                      Zomato: <strong>{todayStats.zomatoCount}</strong> ({restaurant.currency}{todayStats.zomatoTotal})
                    </span>
                  </div>
                </div>

                <div className="menu-search-row" style={{ maxWidth: '100%', marginBottom: '0.65rem' }}>
                  <div className="search-box">
                    <Search className="search-icon-left" size={16} />
                    <input
                      id="delivery-search-input"
                      type="text"
                      placeholder={supportsKannada && menuLang === 'kn' ? 'ಸ್ವಿಗ್ಗಿ / ಜೊಮ್ಯಾಟೊ ಮೆನು ಹುಡುಕಿ...' : `Search ${isSwiggy ? 'Swiggy' : 'Zomato'} menu...`}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="search-input"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        style={{ position: 'absolute', right: '10px', color: '#78716C' }}
                        aria-label="Clear search"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  <MenuViewToggle
                    viewMode={viewMode}
                    onChange={handleSetViewMode}
                    showDensityOptions={!isMobileViewport}
                    idPrefix="delivery"
                  />
                </div>

                <div className="category-carousel">
                  {splitCategoriesIntoRows(activeCategories).map((row, rowIdx) => (
                    <div key={rowIdx} className="category-row">
                      {row.map(category => (
                        <button
                          key={category}
                          type="button"
                          className={`cat-pill ${selectedCategory === category ? 'active' : ''}`}
                          onClick={() => setSelectedCategory(category)}
                        >
                          <CategoryIcon name={category} fallback={activeIcons[category]} size={15} />
                          <span>{getLocalizedCategoryLabel(category, menuLang)}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pos-dishes-scroll">
                {Object.keys(dishesByCategory).length === 0 ? (
                  <div className="empty-state">
                    <h3>{ui.noDishesFound}</h3>
                    <p>{ui.tryAnotherSearch}</p>
                  </div>
                ) : (
                  Object.entries(dishesByCategory).map(([category, items]) => (
                    <div key={category} className="menu-section" style={{ marginBottom: '1.25rem' }}>
                      <div className="section-header" style={{ marginBottom: '0.6rem' }}>
                        <h3 className="section-title" style={{ fontSize: '0.98rem' }}>
                          {getLocalizedCategoryLabel(category, menuLang)}
                        </h3>
                        <span className="section-count">{items.length} {ui.itemsLabel}</span>
                      </div>

                      <div className={`dishes-grid ${POS_GRID_CLASS[effectiveViewMode] || ''}`}>
                        {items.map(dish => (
                          <MenuDishCard
                            key={dish.id}
                            dish={dish}
                            currency={restaurant.currency}
                            quantity={cart[dish.id] || 0}
                            viewMode={effectiveViewMode}
                            lang={menuLang}
                            onAdd={() => updateQuantity(dish.id, 1)}
                            onIncrement={() => updateQuantity(dish.id, 1)}
                            onDecrement={() => updateQuantity(dish.id, -1)}
                          />
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <aside className="pos-cart-pane">
              <div className="pos-cart-card">
                <div className={`pos-cart-head delivery-cart-head ${platform}`}>
                  <div>
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Bike size={15} />
                      <span>{platformLabel}</span>
                    </h3>
                    <span>
                      {totalItemsCount} {totalItemsCount === 1 ? ui.itemSingle : ui.itemPlural} • Prepaid Online
                    </span>
                  </div>
                  {totalItemsCount > 0 && (
                    <button
                      type="button"
                      className="pos-clear-cart-btn"
                      onClick={() => setCart({})}
                    >
                      <Trash2 size={13} />
                      <span>{ui.clear}</span>
                    </button>
                  )}
                </div>

                <div className="pos-cart-items">
                  {cartItems.length === 0 ? (
                    <div className="pos-cart-empty">
                      <Bike size={28} color={isSwiggy ? '#FC8019' : '#E23744'} />
                      <p>Tap <strong>+ {ui.add}</strong> on items to create a <strong>{platformLabel}</strong> KOT &amp; add it to Preparing.</p>
                    </div>
                  ) : (
                    cartItems.map(item => (
                      <div key={item.id} className="pos-cart-item-row">
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="sheet-item-title">{item.displayName || item.name}</div>
                          <span style={{ fontSize: '0.72rem', color: '#78716C' }}>
                            {restaurant.currency}{item.price} {ui.each}
                            {item.price !== item.counterPrice && (
                              <span style={{ marginLeft: '0.35rem', color: isSwiggy ? '#C2410C' : '#B91C1C', fontWeight: 700 }}>
                                (Counter ₹{item.counterPrice})
                              </span>
                            )}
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

                <div className="pos-cart-options" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
                    <input
                      type="text"
                      className="pos-note-input"
                      placeholder={isSwiggy ? 'Swiggy Order ID' : 'Zomato Order ID'}
                      value={platformOrderId}
                      onChange={(e) => setPlatformOrderId(e.target.value)}
                      id="delivery-platform-order-id"
                    />
                    <input
                      type="text"
                      className="pos-note-input"
                      placeholder="Customer name"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      id="delivery-customer-name"
                    />
                  </div>

                  <div className="delivery-packaging-row">
                    <span>Packaging Box (₹{packagingUnit})</span>
                    <div className="stepper-row pos-cart-stepper">
                      <button type="button" onClick={() => setPackagingCount(c => Math.max(0, c - 1))} aria-label="Decrease packaging">
                        <Minus size={13} strokeWidth={2.75} />
                      </button>
                      <span className="stepper-val">{packagingCount}</span>
                      <button type="button" onClick={() => setPackagingCount(c => c + 1)} aria-label="Increase packaging">
                        <Plus size={13} strokeWidth={2.75} />
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    className="pos-note-input"
                    placeholder="Kitchen / Rider instructions..."
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    id="delivery-order-note"
                  />
                </div>

                <div className="pos-cart-foot">
                  <div className="bill-total-row" style={{ marginBottom: '0.7rem' }}>
                    <span>{platformLabel} Total</span>
                    <span style={{ color: isSwiggy ? '#C2410C' : '#B91C1C', fontVariantNumeric: 'tabular-nums' }}>
                      {restaurant.currency}{grandTotal}
                    </span>
                  </div>

                  <button
                    type="button"
                    className={`btn-pos-bill delivery-submit-btn ${platform}`}
                    disabled={totalItemsCount === 0}
                    onClick={handleCreateAggregatorSlip}
                    id="delivery-generate-slip-btn"
                  >
                    <Printer size={16} />
                    <span>{platformLabel}{grandTotal > 0 ? ` • ${restaurant.currency}${grandTotal}` : ''}</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>

          {totalItemsCount > 0 && !isSlipModalOpen && (
            <div className="floating-cart-panel pos-mobile-float-bar">
              <div className="cart-panel-summary">
                <span>{totalItemsCount} {totalItemsCount === 1 ? ui.itemSelectedSingle : ui.itemSelectedPlural} • {platformLabel}</span>
                <strong>{restaurant.currency}{grandTotal}</strong>
              </div>
              <button
                type="button"
                className="btn-view-cart"
                style={{ background: isSwiggy ? '#FC8019' : '#E23744', color: '#FFFFFF' }}
                onClick={handleCreateAggregatorSlip}
                id="delivery-mobile-generate-btn"
              >
                <span>{platformLabel}</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Automatic Aggregator KOT / Delivery Slip Confirmation Modal */}
      {isSlipModalOpen && generatedOrder && (
        <div
          className="receipt-modal-backdrop"
          onClick={() => handleCloseSlipModal(false)}
          id="delivery-slip-modal-backdrop"
        >
          <div className="receipt-modal-card pos-payment-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => handleCloseSlipModal(false)}
              className="pos-modal-close-x"
              title="Close"
            >
              <X size={18} />
            </button>

            <div className="pos-receipt-head-brand">
              <img
                src={getTransparentPrintLogoDataUrl(restaurant) || restaurant.logo}
                alt={restaurant.name}
                className="receipt-print-logo"
              />
              <h2>{restaurant.name}</h2>
              <div className={`delivery-slip-pill ${generatedOrder.platform}`}>
                {generatedOrder.platform === 'swiggy' ? 'SWIGGY ORDER' : 'ZOMATO ORDER'}
              </div>
              <div className="pos-receipt-token">TOKEN {generatedOrder.id}</div>
              <p>
                {generatedOrder.platformOrderId
                  ? `Platform ID: #${generatedOrder.platformOrderId.replace(/^#/, '')} • Preparing`
                  : 'Added to Preparing • Live Aggregator Slip'}
              </p>
            </div>

            <div className="pos-modal-summary">
              {generatedOrder.items.map((item, idx) => (
                <div key={`${item.id || item.name}-${idx}`} className="pos-modal-summary-item">
                  <span>{item.quantity}× {item.name}</span>
                  <span>{restaurant.currency}{item.price * item.quantity}</span>
                </div>
              ))}
              <div className="pos-modal-total">
                <span>Aggregator Total ({generatedOrder.platform === 'swiggy' ? 'Swiggy' : 'Zomato'})</span>
                <strong className="pos-modal-total-amount" style={{ color: generatedOrder.platform === 'swiggy' ? '#C2410C' : '#B91C1C' }}>
                  {restaurant.currency}{generatedOrder.totalAmount}
                </strong>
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
                  onClick={() => triggerAutomaticPrint(generatedOrder)}
                  disabled={isPrinting}
                  className="reports-action-btn rawbt pos-footer-btn"
                  id="delivery-reprint-slip-btn"
                >
                  {isPrinting ? <Loader2 size={14} className="spin-slow" /> : <Printer size={14} />}
                  <span>{isPrinting ? 'Printing...' : didPrintReceipt ? 'Reprint KOT' : 'Print KOT'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setReceiptPreviewOrder(generatedOrder)}
                  className="reports-action-btn secondary pos-footer-btn"
                >
                  <span>View Slip</span>
                </button>
              </div>

              <div className="pos-receipt-secondary-row" style={{ marginTop: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => handleCloseSlipModal(false)}
                  className="reports-action-btn secondary pos-footer-btn"
                  id="delivery-punch-another-btn"
                >
                  <Plus size={14} />
                  <span>Punch Another</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCloseSlipModal(true)}
                  className="btn-pos-next-order"
                  style={{ height: '40px' }}
                  id="delivery-go-board-btn"
                >
                  <span>View Order Hub</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Separate Swiggy & Zomato Prices Editor Modal */}
      {isPriceModalOpen && (
        <div
          className="receipt-modal-backdrop"
          onClick={() => setIsPriceModalOpen(false)}
          id="delivery-prices-modal-backdrop"
        >
          <div className="receipt-modal-card delivery-prices-modal" onClick={(e) => e.stopPropagation()}>
            <div className="delivery-modal-topbar">
              <div>
                <h3>Swiggy &amp; Zomato Menu Prices</h3>
                <p>Set different platform prices (Counter POS prices remain completely unchanged)</p>
              </div>
              <button
                type="button"
                onClick={() => setIsPriceModalOpen(false)}
                style={{ background: 'rgba(255,255,255,0.12)', color: '#FFF', borderRadius: '8px', padding: '0.35rem' }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="delivery-bulk-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <Sparkles size={14} color="#C2410C" />
                <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>Quick Bulk Markup:</span>
                <select
                  value={bulkTarget}
                  onChange={(e) => setBulkTarget(e.target.value)}
                  className="delivery-inline-select"
                >
                  <option value="both">Swiggy + Zomato</option>
                  <option value="swiggy">Swiggy Only</option>
                  <option value="zomato">Zomato Only</option>
                </select>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={bulkPercent}
                  onChange={(e) => setBulkPercent(e.target.value)}
                  className="delivery-inline-num"
                  style={{ width: '58px' }}
                />
                <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>%</span>
                <button
                  type="button"
                  onClick={() => applyBulkDeliveryMarkup({
                    dishes: rawDishes,
                    platform: bulkTarget,
                    percentMarkup: bulkPercent,
                    roundTo: 5,
                    outletId: restaurant.id
                  })}
                  className="reports-action-btn rawbt"
                >
                  <Check size={13} />
                  <span>Apply to All ({rawDishes.length})</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Reset all custom Swiggy/Zomato prices back to Counter prices?')) {
                    saveLocalDeliveryPriceMap({}, restaurant.id);
                  }
                }}
                className="reports-action-btn secondary"
              >
                Reset All
              </button>
            </div>

            <div style={{ padding: '0.65rem 1rem', borderBottom: '1px solid #EDE6D9' }}>
              <div className="search-box" style={{ maxWidth: '100%' }}>
                <Search className="search-icon-left" size={15} />
                <input
                  type="text"
                  className="search-input"
                  placeholder="Search dish to set Swiggy / Zomato price..."
                  value={priceSearch}
                  onChange={(e) => setPriceSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="delivery-prices-scroll">
              <table className="delivery-prices-table">
                <thead>
                  <tr>
                    <th>Dish</th>
                    <th>Counter</th>
                    <th style={{ color: '#C2410C' }}>Swiggy (₹)</th>
                    <th style={{ color: '#B91C1C' }}>Zomato (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPriceDishes.map(dish => {
                    const entry = priceMap[dish.id] || {};
                    return (
                      <tr key={dish.id}>
                        <td>
                          <strong>{getLocalizedDishName(dish, menuLang)}</strong>
                          <span className="sub-cat">{dish.category}</span>
                        </td>
                        <td style={{ fontWeight: 700, color: '#57534E' }}>₹{dish.price}</td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            placeholder={String(dish.price)}
                            value={entry.swiggyPrice ?? ''}
                            onChange={(e) => setDishDeliveryPrice(dish.id, { swiggyPrice: e.target.value }, restaurant.id)}
                            className="delivery-price-input swiggy"
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            placeholder={String(dish.price)}
                            value={entry.zomatoPrice ?? ''}
                            onChange={(e) => setDishDeliveryPrice(dish.id, { zomatoPrice: e.target.value }, restaurant.id)}
                            className="delivery-price-input zomato"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Swiggy & Zomato Printer Setup Modal */}
      {showDeliveryPrinterModal && (
        <div
          className="receipt-modal-backdrop"
          onClick={() => setShowDeliveryPrinterModal(false)}
          id="delivery-win-printer-modal-backdrop"
        >
          <div className="receipt-modal-card pos-payment-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '470px' }}>
            <div className="receipt-modal-head" style={{ textAlign: 'left', padding: '1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem' }}>Swiggy &amp; Zomato Printer</h3>
                  <span style={{ fontSize: '0.75rem', opacity: 0.85 }}>
                    {isUsingCounterFallback
                      ? `Using Same Counter Printer (${counterLanIp || counterPrinterName || 'Auto-Detect'}) • ${paperWidth}`
                      : `Custom Override (${effectiveDeliveryLanIp || savedDeliveryWinPrinter}) • ${paperWidth}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDeliveryPrinterModal(false)}
                  style={{ background: 'rgba(255,255,255,0.12)', color: '#FFF', borderRadius: '8px', padding: '0.35rem' }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="pos-modal-body" style={{ padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '78vh', overflowY: 'auto' }}>
              <div
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  borderRadius: '10px',
                  padding: '0.65rem 0.8rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.5rem',
                  flexWrap: 'wrap'
                }}
              >
                <div style={{ fontSize: '0.76rem', color: '#065F46', lineHeight: 1.35 }}>
                  <strong>{isUsingCounterFallback ? 'Same Counter Printer Active' : 'Switch Back to Counter Printer'}</strong>
                  <div>
                    {counterLanIp
                      ? `Counter LAN: ${counterLanIp}:9100`
                      : counterPrinterName
                        ? `Counter USB: ${counterPrinterName}`
                        : 'Uses the active Counter EPSON / Thermal printer'}
                  </div>
                </div>
                {!isUsingCounterFallback ? (
                  <button
                    type="button"
                    onClick={handleUseCounterPrinter}
                    className="reports-action-btn rawbt"
                    style={{ padding: '0.35rem 0.7rem', fontSize: '0.74rem' }}
                  >
                    <span>Use Counter Printer</span>
                  </button>
                ) : (
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#047857' }}>✓ Active</span>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 600 }}>Roll &amp; Logo Format:</span>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleTogglePaperWidth}
                    className="reports-action-btn secondary"
                    style={{ padding: '0.3rem 0.6rem', fontSize: '0.74rem' }}
                    id="delivery-paper-width-btn"
                  >
                    <span>Roll: {paperWidth}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeLanRasterMode('gs-l')}
                    className={`reports-action-btn ${lanRasterMode === 'gs-l' ? 'rawbt' : 'secondary'}`}
                    style={{ padding: '0.3rem 0.6rem', fontSize: '0.74rem' }}
                  >
                    <span>EPSON (TM)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeLanRasterMode('gs-v-0')}
                    className={`reports-action-btn ${lanRasterMode === 'gs-v-0' ? 'rawbt' : 'secondary'}`}
                    style={{ padding: '0.3rem 0.6rem', fontSize: '0.74rem' }}
                  >
                    <span>Standard (POS-80)</span>
                  </button>
                </div>
              </div>

              <div style={{ background: '#FAF6F0', padding: '0.75rem 0.85rem', borderRadius: '10px', border: '1px solid #E5D9C5', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                    LAN Printer IP (Port 9100)
                  </span>
                  <button
                    type="button"
                    onClick={handleScanDeliveryLan}
                    disabled={lanScanning}
                    className="reports-action-btn rawbt"
                    style={{ padding: '0.32rem 0.65rem', fontSize: '0.74rem' }}
                  >
                    {lanScanning ? <Loader2 size={12} className="spin-slow" /> : <RefreshCw size={12} />}
                    <span>{lanScanning ? 'Scanning...' : 'Scan LAN'}</span>
                  </button>
                </div>

                {scannedIps.length > 0 && (
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {scannedIps.map((ip) => {
                      const isCounterIp = counterLanIp && ip === counterLanIp;
                      return (
                        <button
                          key={ip}
                          type="button"
                          className={`reports-action-btn ${effectiveDeliveryLanIp === ip ? 'rawbt' : 'secondary'}`}
                          onClick={() => handleSaveDeliveryLanIp(ip)}
                          title={isCounterIp ? `Use Counter EPSON (${ip}:9100)` : `Select ${ip}:9100`}
                        >
                          <span>{ip}:9100 {isCounterIp ? '(Counter)' : ''}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    className="pos-note-input"
                    style={{ flex: 1, margin: 0, background: '#FFF' }}
                    placeholder={counterLanIp ? `Default: ${counterLanIp} (Counter)` : 'LAN Printer IP (e.g. 192.168.1.51)'}
                    value={lanIpInput}
                    onChange={(e) => setLanIpInput(e.target.value)}
                    id="delivery-lan-ip-input"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveDeliveryLanIp()}
                    disabled={lanTesting}
                    className="reports-action-btn bluetooth"
                  >
                    <span>Save IP</span>
                  </button>
                  {savedDedicatedLanIp && (
                    <button
                      type="button"
                      onClick={() => handleSaveDeliveryLanIp('')}
                      className="reports-action-btn secondary"
                    >
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.75rem', opacity: 0.85 }}>
                    {effectiveDeliveryLanIp
                      ? `Active LAN: ${effectiveDeliveryLanIp}:9100${isUsingCounterFallback ? ' (Counter)' : ''}`
                      : 'No LAN IP saved'}
                  </span>
                  <button
                    type="button"
                    onClick={handleTestDeliveryPrint}
                    disabled={lanTesting || (!effectiveDeliveryLanIp && !normalizeLanIpInput(lanIpInput) && !savedDeliveryWinPrinter && !usbReady && !bleReady)}
                    className="reports-action-btn rawbt"
                    style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem' }}
                  >
                    <Printer size={13} />
                    <span>Test Print</span>
                  </button>
                </div>

                {lanStatusMsg && (
                  <div className="receipt-status-banner info" style={{ margin: 0 }}>
                    <span>{lanStatusMsg}</span>
                  </div>
                )}
              </div>

              <details style={{ border: '1px solid rgba(128,128,128,0.22)', borderRadius: '10px', padding: '0.55rem 0.75rem' }} open={isWinApp && !effectiveDeliveryLanIp}>
                <summary style={{ cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 }}>
                  USB Cable or Bluetooth KOT Printer
                </summary>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.55rem' }}>
                  {isWinApp && (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#44403C' }}>
                          Windows USB: {savedDeliveryWinPrinter || 'None assigned'}
                        </span>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          {savedDedicatedWinPrinter && (
                            <button type="button" className="reports-action-btn secondary" onClick={() => handleSelectWinPrinter('')}>
                              Unassign
                            </button>
                          )}
                          <button type="button" onClick={handleOpenPrinterModal} className="reports-action-btn secondary">
                            <RefreshCw size={12} />
                            <span>Refresh</span>
                          </button>
                        </div>
                      </div>

                      {loadingWinPrinters ? (
                        <div style={{ fontSize: '0.8rem', padding: '0.4rem 0' }}>Scanning Windows printers...</div>
                      ) : winPrinterError ? (
                        <div style={{ color: '#DC2626', fontSize: '0.8rem' }}>{winPrinterError}</div>
                      ) : winPrinters.length === 0 ? (
                        <div style={{ color: '#78716C', fontSize: '0.78rem' }}>No Windows printers found.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '150px', overflowY: 'auto' }}>
                          {winPrinters.map((p) => {
                            const isSelected = !savedDedicatedLanIp && savedDeliveryWinPrinter === p.name;
                            const isCounterEpson =
                              (counterPrinterName && p.name === counterPrinterName) ||
                              /^\s*epson\s*$/i.test(p.name || '');
                            return (
                              <button
                                key={p.name}
                                type="button"
                                onClick={() => handleSelectWinPrinter(p.name)}
                                className={`reports-action-btn ${isSelected ? 'rawbt' : 'secondary'}`}
                                style={{ justifyContent: 'space-between', padding: '0.5rem 0.75rem', textAlign: 'left', width: '100%' }}
                              >
                                <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                                  <Printer size={13} />
                                  <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {p.displayName || p.name}
                                  </strong>
                                  {isCounterEpson && (
                                    <span style={{ fontSize: '0.65rem', color: '#B45309', fontWeight: 800 }}>
                                      (Counter)
                                    </span>
                                  )}
                                </span>
                                {isSelected && <CheckCircle2 size={14} />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}

                  {!isWinApp && isWebUsbSupported() && (
                    <button
                      type="button"
                      onClick={handleToggleUsbPrinter}
                      className={`reports-action-btn ${usbReady ? 'rawbt' : 'secondary'}`}
                      style={{ justifyContent: 'center', width: '100%' }}
                      id="delivery-usb-pair-btn"
                    >
                      <Usb size={13} />
                      <span>{usbReady ? `USB Connected: ${usbLabel}` : 'Pair USB Thermal Printer'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleBlePrinter}
                    className={`reports-action-btn ${bleReady ? 'rawbt' : 'bluetooth'}`}
                    style={{ justifyContent: 'center', width: '100%' }}
                    id="delivery-printer-connect-btn"
                  >
                    <Bluetooth size={13} />
                    <span>{bleReady ? 'BLE KOT Connected (Disconnect)' : 'Pair Bluetooth KOT Printer'}</span>
                  </button>
                </div>
              </details>
            </div>
          </div>
        </div>
      )}

      {showHubSettingsModal && (
        <div
          className="receipt-modal-backdrop"
          onClick={() => setShowHubSettingsModal(false)}
          id="delivery-settings-modal-backdrop"
        >
          <div className="receipt-modal-card pos-payment-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '410px' }}>
            <div className="receipt-modal-head" style={{ textAlign: 'left', padding: '1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem' }}>Online Order Settings</h3>
                  <span style={{ fontSize: '0.75rem', opacity: 0.85 }}>
                    Prices, Auto-Print, Language &amp; Demo Controls
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHubSettingsModal(false)}
                  style={{ background: 'rgba(255,255,255,0.12)', color: '#FFF', borderRadius: '8px', padding: '0.35rem' }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="pos-modal-body" style={{ padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {supportsKannada && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>Menu Language</span>
                  <MenuLanguageToggle idPrefix="delivery-modal" />
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowHubSettingsModal(false);
                  setIsPriceModalOpen(true);
                }}
                className="reports-action-btn secondary"
                style={{ justifyContent: 'space-between', width: '100%', padding: '0.65rem 0.85rem' }}
                id="delivery-edit-prices-btn"
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                  <IndianRupee size={14} />
                  <span>Manage Swiggy &amp; Zomato Prices</span>
                </span>
                <strong>{customPriceCount} set</strong>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={autoPrintEnabled}
                onClick={handleToggleAutoPrint}
                className={`reports-action-btn ${autoPrintEnabled ? 'rawbt' : 'secondary'}`}
                style={{ justifyContent: 'space-between', width: '100%', padding: '0.65rem 0.85rem' }}
                id="delivery-autoprint-toggle-btn"
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Printer size={14} />
                  <span>Auto-Print KOT on Punch / Accept</span>
                </span>
                <strong>{autoPrintEnabled ? 'ON' : 'OFF'}</strong>
              </button>

              {!hasSampleOrders ? (
                <button
                  type="button"
                  onClick={() => {
                    seedSampleDeliveryOrders(restaurant.id);
                    setShowHubSettingsModal(false);
                  }}
                  className="reports-action-btn secondary"
                  style={{ justifyContent: 'space-between', width: '100%', padding: '0.65rem 0.85rem' }}
                  id="pp-load-demo-btn"
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Sparkles size={14} />
                    <span>Load Demo Orders (Preview)</span>
                  </span>
                  <span>3 cards</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    clearLocalDeliveryOrders(restaurant.id);
                    setShowHubSettingsModal(false);
                  }}
                  className="reports-action-btn secondary"
                  style={{ justifyContent: 'space-between', width: '100%', padding: '0.65rem 0.85rem', color: '#B91C1C' }}
                  id="pp-clear-demo-btn"
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Trash2 size={14} />
                    <span>Clear All Orders</span>
                  </span>
                </button>
              )}
            </div>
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
    </div>
  );
}
