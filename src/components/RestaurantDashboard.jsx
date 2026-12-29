import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getOutletById } from '../services/outletService';
import { 
  getAllOrders, updateOrderStatus, updateOrderPaymentMethod, subscribeToOrders, 
  playNewOrderAlert, removeOrderFromKitchen, clearCompletedKitchenOrders,
  VOICE_OPTIONS, getSyncStatus, subscribeToSyncStatus, syncOrdersFromCloud, isHDOrder
} from '../services/orderService';
import { ChefHat, Volume2, VolumeX, ArrowLeft, RefreshCw, Sparkles, Clock, BarChart3, Trash2, CheckCheck, Bell, Mic, ChevronDown, Printer, Bluetooth, Banknote, Smartphone } from 'lucide-react';
import ReceiptModal from './ReceiptModal';
import PlatformLogo from './PlatformLogo';
import { printBillAuto } from '../services/thermalPrinterService';
import {
  getLocalDeliveryOrders,
  subscribeToLocalDelivery,
  syncDeliveryOrdersFromCloud,
  updateLocalDeliveryOrderStatus,
  isDeliveryEnabledOutlet
} from '../services/deliverySandboxService';

function getKitchenDismissedStorageKey(outletId = 'mysuru-express') {
  return `coc_kitchen_dismissed_delivery_${outletId || 'mysuru-express'}`;
}

function readDismissedDeliveryIds(outletId = 'mysuru-express') {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(getKitchenDismissedStorageKey(outletId));
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function writeDismissedDeliveryIds(outletId, idSet) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      getKitchenDismissedStorageKey(outletId),
      JSON.stringify(Array.from(idSet).slice(-120))
    );
  } catch {
    // Ignore storage issues
  }
}

function isKitchenDeliveryOrder(order) {
  const src = String(order?.orderSource || order?.platform || '').trim().toLowerCase();
  return order?.orderType === 'delivery' || src === 'swiggy' || src === 'zomato';
}

function getColumnCount(width) {
  if (width <= 680) return 1;
  if (width <= 1100) return 2;
  return 3;
}

function formatTimeAgo(dateStr) {
  if (!dateStr) return 'Just now';
  try {
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diff < 60) return 'Just now';
    const minutes = Math.floor(diff / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  } catch {
    return 'Just now';
  }
}

export default function RestaurantDashboard({ 
  currentRestaurantId = 'court-diyanvi',
  onBackToMenu,
  backButtonLabel = 'Menu',
  backButtonTitle = 'Return to Customer Menu',
  onOpenReports,
  soundEnabled = true,
  selectedVoice = 'female-warm',
  autoPrintMode = 'off',
  printStatusMsg = '',
  printErrorMsg = '',
  onSetPrintStatusMsg = () => {},
  onSetPrintErrorMsg = () => {},
  onToggleSound = () => {},
  onVoiceChange = () => {},
  onTestBell = () => {},
  onAutoPrintModeChange = () => {}
}) {
  const [orders, setOrders] = useState(() => getAllOrders(currentRestaurantId));
  const [deliveryOrders, setDeliveryOrders] = useState(() =>
    isDeliveryEnabledOutlet(currentRestaurantId) ? getLocalDeliveryOrders(currentRestaurantId) : []
  );
  const [dismissedDeliveryIds, setDismissedDeliveryIds] = useState(() =>
    readDismissedDeliveryIds(currentRestaurantId)
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState('Just now');
  const [syncStatus, setSyncStatus] = useState(() => getSyncStatus());
  const [receiptOrder, setReceiptOrder] = useState(null);
  const dashboardWrapRef = useRef(null);
  const [columnCount, setColumnCount] = useState(() =>
    typeof window !== 'undefined' ? getColumnCount(window.innerWidth) : 3
  );

  useEffect(() => {
    const updateCols = () => {
      const measuredWidth = dashboardWrapRef.current?.clientWidth || window.innerWidth;
      const next = getColumnCount(measuredWidth);
      setColumnCount(prev => (prev === next ? prev : next));
    };

    updateCols();
    let observer = null;
    if (typeof ResizeObserver !== 'undefined' && dashboardWrapRef.current) {
      observer = new ResizeObserver(updateCols);
      observer.observe(dashboardWrapRef.current);
    }
    window.addEventListener('resize', updateCols);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateCols);
    };
  }, []);

  const knownOrderIdsRef = useRef(new Set(orders.map(o => o.id)));
  const printedBillIdsRef = useRef(new Set(orders.map(o => o.id)));
  const printQueueRef = useRef(Promise.resolve());
  const wakeLockRef = useRef(null);
  const isFirstLoadRef = useRef(true);
  const ordersRef = useRef(orders);
  const soundEnabledRef = useRef(soundEnabled);
  const selectedVoiceRef = useRef(selectedVoice);
  const autoPrintModeRef = useRef(autoPrintMode);
  const onSetPrintStatusMsgRef = useRef(onSetPrintStatusMsg);
  const onSetPrintErrorMsgRef = useRef(onSetPrintErrorMsg);

  useEffect(() => {
    onSetPrintStatusMsgRef.current = onSetPrintStatusMsg;
  }, [onSetPrintStatusMsg]);

  useEffect(() => {
    onSetPrintErrorMsgRef.current = onSetPrintErrorMsg;
  }, [onSetPrintErrorMsg]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
  }, [selectedVoice]);

  useEffect(() => {
    autoPrintModeRef.current = autoPrintMode;
  }, [autoPrintMode]);

  // Keep Android screen awake while Auto-Print Bill is enabled so Firebase & printer stay live
  useEffect(() => {
    let cancelled = false;

    const acquireWakeLock = async () => {
      if (autoPrintMode === 'off') {
        if (wakeLockRef.current) {
          try { await wakeLockRef.current.release(); } catch { /* ignore */ }
          wakeLockRef.current = null;
        }
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.wakeLock) {
        try {
          const lock = await navigator.wakeLock.request('screen');
          if (!cancelled) {
            wakeLockRef.current = lock;
          } else {
            lock.release().catch(() => {});
          }
        } catch {
          // Ignore if browser/battery mode denies wake lock
        }
      }
    };

    acquireWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && autoPrintMode !== 'off') {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [autoPrintMode]);

  const restaurant = useMemo(() => {
    return getOutletById(currentRestaurantId);
  }, [currentRestaurantId]);

  const restaurantRef = useRef(restaurant);
  useEffect(() => {
    restaurantRef.current = restaurant;
  }, [restaurant]);

  // Strict sorting: Newest regular + Swiggy/Zomato orders ALWAYS appear at the very top, hiding dismissed & COC HD orders
  const cafeOrders = useMemo(() => {
    const regularList = orders.filter(
      o => o.restaurantId === restaurant.id && !o.dismissedFromKitchen && !isHDOrder(o)
    );
    const deliveryList = isDeliveryEnabledOutlet(restaurant.id)
      ? deliveryOrders.filter(
          o => !o.isSampleDemo && o.status !== 'cancelled' && !o.clearedFromBoard && !dismissedDeliveryIds.has(o.id)
        )
      : [];
    return [...regularList, ...deliveryList]
      .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  }, [orders, deliveryOrders, dismissedDeliveryIds, restaurant.id]);

  // Balanced shortest-column masonry so tall orders never leave black gaps beside short cards
  const masonryColumns = useMemo(() => {
    const cols = Array.from({ length: columnCount }, () => []);
    const heights = Array(columnCount).fill(0);

    cafeOrders.forEach((order, index) => {
      const estHeight = 3.5 + (order.items?.length || 1);
      let targetCol = index;
      if (index >= columnCount) {
        targetCol = 0;
        for (let c = 1; c < columnCount; c++) {
          if (heights[c] < heights[targetCol]) {
            targetCol = c;
          }
        }
      }
      cols[targetCol].push({ order, index });
      heights[targetCol] += estHeight;
    });

    return cols;
  }, [cafeOrders, columnCount]);

  const completedCount = useMemo(() => {
    return cafeOrders.filter(o => o.status === 'completed').length;
  }, [cafeOrders]);

  const currentVoiceObj = useMemo(() => {
    return VOICE_OPTIONS.find(v => v.id === selectedVoice) || VOICE_OPTIONS[0];
  }, [selectedVoice]);

  const handleRemoveCard = (order, e) => {
    if (e) e.stopPropagation();
    if (isKitchenDeliveryOrder(order)) {
      const nextSet = new Set(dismissedDeliveryIds);
      nextSet.add(order.id);
      setDismissedDeliveryIds(nextSet);
      writeDismissedDeliveryIds(currentRestaurantId, nextSet);
      return;
    }
    removeOrderFromKitchen(order.id, currentRestaurantId);
    const fresh = getAllOrders(currentRestaurantId);
    setOrders(fresh);
  };

  const handleClearAllCompleted = () => {
    clearCompletedKitchenOrders(restaurant.id);
    const fresh = getAllOrders(currentRestaurantId);
    setOrders(fresh);

    if (isDeliveryEnabledOutlet(restaurant.id)) {
      const nextSet = new Set(dismissedDeliveryIds);
      deliveryOrders
        .filter(o => o.status === 'completed')
        .forEach(o => { if (o?.id) nextSet.add(o.id); });
      setDismissedDeliveryIds(nextSet);
      writeDismissedDeliveryIds(currentRestaurantId, nextSet);
    }
  };

  // Auto-sync mechanism: Firebase real-time listener + BroadcastChannel + storage events + 2s local heartbeat
  useEffect(() => {
    const handleNewData = (freshOrders) => {
      const regularOrders = freshOrders.filter(o => !isHDOrder(o));

      // First load / refresh: populate known orders without alert or duplicate bill printing
      if (isFirstLoadRef.current) {
        isFirstLoadRef.current = false;
        knownOrderIdsRef.current = new Set(regularOrders.map(o => o.id));
        printedBillIdsRef.current = new Set(regularOrders.map(o => o.id));
        setOrders(freshOrders);
        return;
      }

      // Check if new incoming regular orders arrived (COC HD & already-completed Counter POS orders never alert/print in kitchen)
      const unseenOrders = regularOrders.filter(o => !knownOrderIdsRef.current.has(o.id));
      if (unseenOrders.length > 0) {
        unseenOrders.forEach(o => knownOrderIdsRef.current.add(o.id));
        const newKitchenOrders = unseenOrders.filter(
          o => (o.status === 'new' || (o.orderSource === 'cafe-pos' && o.status === 'preparing')) && !o.dismissedFromKitchen
        );

        if (soundEnabledRef.current && newKitchenOrders.length > 0) {
          const newest = [...newKitchenOrders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
          if (newest) {
            playNewOrderAlert(newest.id, selectedVoiceRef.current);
          }
        }

        // Queue Automatic Full Bill Printing if enabled
        const activePrintMode = autoPrintModeRef.current;
        if (activePrintMode && activePrintMode !== 'off' && newKitchenOrders.length > 0) {
          const toPrint = [...newKitchenOrders]
            .filter(o => !o.skipKitchenAutoPrint && !printedBillIdsRef.current.has(o.id))
            .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

          toPrint.forEach(orderToPrint => {
            printedBillIdsRef.current.add(orderToPrint.id);
            printQueueRef.current = printQueueRef.current
              .then(async () => {
                onSetPrintErrorMsgRef.current('');
                onSetPrintStatusMsgRef.current(`Auto-printing Bill #${orderToPrint.id}...`);
                await printBillAuto(orderToPrint, restaurantRef.current, activePrintMode);
                onSetPrintStatusMsgRef.current(`Bill #${orderToPrint.id} printed automatically`);
                setTimeout(() => onSetPrintStatusMsgRef.current(''), 3500);
              })
              .catch(err => {
                console.warn('Auto-Print Bill error:', err);
                onSetPrintErrorMsgRef.current(err?.message || `Auto-Print failed for Bill #${orderToPrint.id}`);
              });
          });
        }
      }

      setOrders(freshOrders);
      setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };

    // 1. Cross-tab & Real-time Cloud event listener (persistent, never torn down on order change)
    const unsubscribeOrders = subscribeToOrders((newOrders) => {
      handleNewData(newOrders);
    }, currentRestaurantId);

    const unsubscribeStatus = subscribeToSyncStatus((status) => {
      setSyncStatus(status);
    });

    // 2. Lightweight local heartbeat (O(1) reference/signature check, never serializing megabytes every 2s)
    const getOrdersSignature = (list) => {
      if (!Array.isArray(list)) return '0';
      const head = list.slice(0, 12).map(o => `${o.id}:${o.status}:${o.paymentMethod || ''}:${o.dismissedFromKitchen ? 1 : 0}`).join('|');
      return `${list.length}#${head}`;
    };

    const interval = setInterval(() => {
      const fresh = getAllOrders(currentRestaurantId);
      if (fresh !== ordersRef.current && getOrdersSignature(fresh) !== getOrdersSignature(ordersRef.current)) {
        handleNewData(fresh);
      }
    }, 2000);

    return () => {
      unsubscribeOrders();
      unsubscribeStatus();
      clearInterval(interval);
    };
  }, [currentRestaurantId]);

  // Subscribe to Swiggy & Zomato orders for outlets with delivery enabled so Kitchen sees them live
  useEffect(() => {
    setDismissedDeliveryIds(readDismissedDeliveryIds(currentRestaurantId));
    if (!isDeliveryEnabledOutlet(currentRestaurantId)) {
      setDeliveryOrders([]);
      return undefined;
    }

    const initialList = getLocalDeliveryOrders(currentRestaurantId);
    setDeliveryOrders(initialList);
    const seenDeliveryIds = new Set(initialList.map(o => o?.id).filter(Boolean));
    let hydrated = false;

    const unsubDelivery = subscribeToLocalDelivery(currentRestaurantId, ({ orders: nextDel, source }) => {
      if (!Array.isArray(nextDel)) return;
      setDeliveryOrders(nextDel);
      setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

      if (source !== 'firebase') return;
      if (!hydrated) {
        nextDel.forEach(o => { if (o?.id) seenDeliveryIds.add(o.id); });
        hydrated = true;
        return;
      }

      const incoming = nextDel.filter(
        o => o?.id && !seenDeliveryIds.has(o.id) && !o.isSampleDemo && o.status !== 'cancelled' && o.status !== 'completed'
      );
      nextDel.forEach(o => { if (o?.id) seenDeliveryIds.add(o.id); });

      if (soundEnabledRef.current && incoming.length > 0) {
        const newest = [...incoming].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
        if (newest) {
          playNewOrderAlert(newest.id, selectedVoiceRef.current);
        }
      }
    });

    return () => {
      unsubDelivery();
    };
  }, [currentRestaurantId]);

  // Manual Sync button handler — pulls directly from Firebase Cloud RTDB
  const handleManualSync = async () => {
    setIsSyncing(true);
    const [fresh, freshDel] = await Promise.all([
      syncOrdersFromCloud(currentRestaurantId),
      isDeliveryEnabledOutlet(currentRestaurantId)
        ? syncDeliveryOrdersFromCloud(currentRestaurantId)
        : Promise.resolve([])
    ]);
    setOrders(fresh);
    if (Array.isArray(freshDel)) {
      setDeliveryOrders(freshDel);
    }
    setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    
    setTimeout(() => {
      setIsSyncing(false);
    }, 600);
  };

  const handleNextStatus = (order, currentStatus) => {
    let nextStatus = 'preparing';
    if (currentStatus === 'new') nextStatus = 'preparing';
    else if (currentStatus === 'preparing') nextStatus = 'ready';
    else if (currentStatus === 'ready') nextStatus = 'completed';

    if (isKitchenDeliveryOrder(order)) {
      updateLocalDeliveryOrderStatus(order, nextStatus, currentRestaurantId);
      setDeliveryOrders(getLocalDeliveryOrders(currentRestaurantId));
      return;
    }

    updateOrderStatus(order.id, nextStatus, currentRestaurantId);
    const updated = getAllOrders(currentRestaurantId);
    setOrders(updated);
  };

  const handleSetPaymentMethod = (orderId, method) => {
    updateOrderPaymentMethod(orderId, method, currentRestaurantId);
    setOrders(getAllOrders(currentRestaurantId));
  };


  return (
    <div ref={dashboardWrapRef} className="dashboard-mobile-wrap">
      {/* Top Bar */}
      <div className="dash-top-bar">
        <div style={{ minWidth: 0 }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: '800', letterSpacing: '-0.015em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Live Kitchen Order Feed
          </h3>
          <p style={{ fontSize: '0.7rem', color: 'var(--color-gold)', fontWeight: '700' }}>
            {restaurant.branchName ? `${restaurant.branchName} • Real-Time Order Stream` : 'Real-Time Order Stream'}
          </p>
        </div>

        <div className="dash-top-actions">
          {/* Action Group 1: Feed & Navigation */}
          <div className="dash-actions-group dash-nav-group">
            {/* 1. Sync Refresh Button */}
            <button 
              onClick={handleManualSync}
              className={`dash-sync-btn ${isSyncing ? 'spinning' : ''}`}
              title={`Click to sync orders manually (Last synced: ${lastSyncTime})`}
              id="manual-sync-btn"
            >
              <RefreshCw size={13} className={isSyncing ? 'spin-icon' : ''} />
              <span>{isSyncing ? 'Syncing…' : 'Sync'}</span>
            </button>

            {/* 2. View & Download Reports Button */}
            {onOpenReports && (
              <button
                onClick={onOpenReports}
                className="dash-sync-btn"
                title="View & Download Sales Reports"
                id="dash-reports-btn"
              >
                <BarChart3 size={13} />
                <span>Reports</span>
              </button>
            )}

            {/* 3. Back Navigation (Counter POS or Customer Menu) */}
            {onBackToMenu && (
              <button 
                onClick={onBackToMenu}
                className="dash-sync-btn dash-menu-btn"
                title={backButtonTitle}
                id="dash-menu-btn"
              >
                <ArrowLeft size={13} />
                <span>{backButtonLabel}</span>
              </button>
            )}
          </div>

          {/* Action Group 2: Audio & Voice Alerts */}
          <div className="dash-actions-group dash-audio-group">
            {/* Speaker Voice & Chime Toggle */}
            <button 
              onClick={onToggleSound}
              className={`sound-speaker-btn ${soundEnabled ? 'active' : ''}`}
              title={soundEnabled ? 'Speaker Voice & Chime ON (Click to mute)' : 'Speaker Muted (Click to turn ON)'}
              id="speaker-toggle-btn"
            >
              {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
              <span>{soundEnabled ? 'Sound ON' : 'Muted'}</span>
            </button>

            {/* Announcement Voice Selector Dropdown Button */}
            <div className="voice-selector-box" title="Change Announcement Voice & Accent" id="dash-voice-selector-box">
              <Mic size={12} style={{ color: 'var(--color-gold)', flexShrink: 0 }} />
              <span className="voice-btn-label">
                {currentVoiceObj.shortLabel || currentVoiceObj.label}
              </span>
              <ChevronDown size={11} style={{ color: 'var(--color-gold)', opacity: 0.8, flexShrink: 0 }} />
              <select
                value={selectedVoice}
                onChange={onVoiceChange}
                className="voice-select-hidden-overlay"
                id="dash-voice-select"
                aria-label="Order Announcement Voice"
              >
                {VOICE_OPTIONS.map(opt => (
                  <option key={opt.id} value={opt.id} style={{ background: '#1C1917', color: '#FFFFFF' }}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Immediate Audio Test Button */}
            {soundEnabled && (
              <button
                onClick={onTestBell}
                className="dash-sync-btn dash-test-btn"
                title="Click to test kitchen audio chime & voice"
                id="test-sound-btn"
              >
                <Bell size={13} />
                <span>Test Bell</span>
              </button>
            )}

            {/* Auto-Print Bill Mode Selector (BLE / Desktop Serial) */}
            <div
              className={`voice-selector-box kot-selector-box ${autoPrintMode !== 'off' ? 'kot-active' : ''}`}
              title="Automatic Bill Printing when new order is placed"
              id="dash-auto-print-selector-box"
            >
              {autoPrintMode === 'ble' ? (
                <Bluetooth size={12} style={{ color: '#4ADE80', flexShrink: 0 }} />
              ) : (
                <Printer size={12} style={{ color: autoPrintMode !== 'off' ? '#4ADE80' : 'var(--color-gold)', flexShrink: 0 }} />
              )}
              <span className="voice-btn-label">
                {autoPrintMode === 'off' && 'Auto-Print: OFF'}
                {autoPrintMode === 'ble' && 'Auto-Print: BLE'}
                {autoPrintMode === 'serial' && 'Auto-Print: Serial'}
              </span>
              <ChevronDown size={11} style={{ color: 'var(--color-gold)', opacity: 0.8, flexShrink: 0 }} />
              <select
                value={autoPrintMode}
                onChange={onAutoPrintModeChange}
                className="voice-select-hidden-overlay"
                id="dash-auto-print-select"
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
      </div>

      {/* Auto-Print Bill Status / Error Banner */}
      {(printStatusMsg || printErrorMsg) && (
        <div className={`kot-banner ${printErrorMsg ? 'error' : 'info'}`}>
          <span>{printErrorMsg || printStatusMsg}</span>
          {printErrorMsg && (
            <button
              type="button"
              onClick={() => setPrintErrorMsg('')}
              style={{ color: 'inherit', fontWeight: '800', fontSize: '0.72rem' }}
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Auto-Sync Live Indicator Banner */}
      <div className="sync-status-indicator-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span
            className="live-pulse-dot"
            style={
              syncStatus === 'permission_denied' || syncStatus === 'error'
                ? { background: '#EF4444', boxShadow: '0 0 6px #EF4444' }
                : syncStatus === 'connecting'
                ? { background: '#FBBF24', boxShadow: '0 0 6px #FBBF24' }
                : undefined
            }
          />
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: '700',
              color:
                syncStatus === 'permission_denied' || syncStatus === 'error'
                  ? '#FCA5A5'
                  : syncStatus === 'connecting'
                  ? '#FDE68A'
                  : '#4ADE80'
            }}
          >
            {syncStatus === 'connected' && 'Live Cloud Auto-Sync Active'}
            {syncStatus === 'connecting' && 'Connecting Cloud Sync…'}
            {syncStatus === 'permission_denied' && 'Cloud Sync Blocked (Update Firebase RTDB Rules)'}
            {syncStatus === 'error' && 'Cloud Sync Offline — Local Mode'}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.5)' }}>
            {cafeOrders.length} {cafeOrders.length === 1 ? 'ticket' : 'tickets'}
          </span>
          {completedCount > 0 && (
            <button 
              onClick={handleClearAllCompleted}
              className="btn-clear-completed-all"
              title="Clear all completed tickets from kitchen feed"
              id="clear-all-completed-btn"
            >
              <CheckCheck size={12} />
              <span>Clear Done ({completedCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Orders Feed */}
      {cafeOrders.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '6rem 1rem', color: 'rgba(255,255,255,0.45)' }}>
          <ChefHat size={48} color="#C5A880" style={{ margin: '0 auto 0.75rem', opacity: 0.7 }} />
          <p style={{ fontSize: '1.1rem', fontWeight: '600', color: 'rgba(255,255,255,0.6)', marginBottom: '0.35rem' }}>Kitchen is quiet</p>
          <p style={{ fontSize: '0.82rem' }}>No incoming orders right now.</p>
          <button
            onClick={handleManualSync}
            className="dash-sync-btn"
            style={{ margin: '1.25rem auto 0', display: 'flex' }}
          >
            <RefreshCw size={13} /> Check for New Orders
          </button>
        </div>
      ) : (
        <div className="orders-masonry">
          {masonryColumns.map((colItems, colIdx) => (
            <div key={colIdx} className="orders-masonry-col">
              {colItems.map(({ order, index }) => {
                const isTopOrder = index === 0 && order.status !== 'completed';
                const isDeliveryOrd = isKitchenDeliveryOrder(order);
                const deliveryPlatform = (order.platform || order.orderSource) === 'zomato' ? 'zomato' : 'swiggy';
                const cleanPlatformId = String(order.platformOrderId || '').trim().replace(/^#/, '');
                const isCounterPaidOrder = !isDeliveryOrd && order.orderSource === 'cafe-pos' && (order.paymentMethod === 'upi' || order.paymentMethod === 'cash');

                return (
                  <div 
                    key={order._fbKey || `${order.id}-${order.createdAt || index}`} 
                    className={`order-ticket ${order.status} ${isTopOrder ? 'latest-arrival' : ''}`}
                    id={`order-ticket-${order.id}`}
                  >
                    <div className="ticket-top-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {isDeliveryOrd && <PlatformLogo platform={deliveryPlatform} size={18} />}
                        <span className="ticket-token">
                          {isDeliveryOrd
                            ? `${deliveryPlatform === 'zomato' ? 'Zomato' : 'Swiggy'} ${order.id}`
                            : `Token ${order.id}`}
                        </span>
                        {isDeliveryOrd && cleanPlatformId && (
                          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#57534E' }}>
                            #{cleanPlatformId}
                          </span>
                        )}
                        {isTopOrder && (
                          <span className="badge-new-arrival">
                            <Sparkles size={10} /> NEWEST
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                        <span style={{ fontSize: '0.68rem', color: '#78716C', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', whiteSpace: 'nowrap' }}>
                          <Clock size={11} /> {formatTimeAgo(order.createdAt)}
                        </span>
                        <span className={`ticket-status-tag ${order.status}`}>
                          {order.status === 'new' && 'NEW'}
                          {order.status === 'preparing' && (isCounterPaidOrder ? 'CONFIRMED' : 'COOKING')}
                          {order.status === 'ready' && 'READY'}
                          {order.status === 'completed' && 'COMPLETED'}
                        </span>
                      </div>
                    </div>

                    {isDeliveryOrd && order.customerName && (
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#57534E', marginBottom: '0.2rem' }}>
                        Customer: {order.customerName}
                      </div>
                    )}

                    {/* Items Breakdown */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', margin: '0.25rem 0' }}>
                      {(order.items || []).map((item, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                          <span><strong>{item.quantity}x</strong> {item.name}</span>
                          <span>{restaurant.currency}{(Number(item.price) || 0) * (Number(item.quantity) || 1)}</span>
                        </div>
                      ))}
                    </div>

                    {order.notes && (
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#9A3412', background: '#FFF7ED', border: '1px solid #FED7AA', borderRadius: '6px', padding: '0.28rem 0.5rem', marginTop: '0.25rem' }}>
                        Note: {order.notes}
                      </div>
                    )}

                    {/* Action Button, Bill Button & Total */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #E7E2DC', paddingTop: '0.5rem', marginTop: '0.25rem', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '0.95rem' }}>{restaurant.currency}{order.totalAmount}</strong>
                        {isCounterPaidOrder && (
                          <span className={`ticket-paid-readonly ${order.paymentMethod}`}>
                            {order.paymentMethod === 'upi' ? 'Paid - Online' : 'Paid - Cash'}
                          </span>
                        )}
                        {isDeliveryOrd && (
                          <span className="ticket-paid-readonly upi">
                            PREPAID
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <button 
                          className="ticket-bill-btn"
                          onClick={() => setReceiptOrder(order)}
                          title="View & Print Bill Receipt"
                          id={`ticket-bill-btn-${order.id}`}
                        >
                          Bill
                        </button>

                        {order.status === 'new' && (
                          <button 
                            className="ticket-action-btn"
                            onClick={() => handleNextStatus(order, order.status)}
                          >
                            Accept & Cook
                          </button>
                        )}
                        {order.status === 'preparing' && (
                          <button 
                            className="ticket-action-btn"
                            style={{ background: '#15803D', color: '#FFFFFF' }}
                            onClick={() => handleNextStatus(order, order.status)}
                          >
                            Mark Ready
                          </button>
                        )}
                        {order.status === 'ready' && (
                          <button 
                            className="ticket-action-btn"
                            style={{ background: '#231E1B', color: '#FFFFFF' }}
                            onClick={() => handleNextStatus(order, order.status)}
                          >
                            Mark Delivered
                          </button>
                        )}
                        {order.status === 'completed' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                            <span style={{ fontSize: '0.75rem', color: '#15803D', fontWeight: '800' }}>
                              ✓ Done
                            </span>
                            <button 
                              className="ticket-remove-card-btn"
                              onClick={(e) => handleRemoveCard(order, e)}
                              title="Remove card from kitchen screen"
                              id={`remove-card-${order.id}`}
                            >
                              <Trash2 size={12} />
                              <span>Remove Card</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Cash / UPI Payment Marking (Only for unpaid / QR orders, not already-paid Counter POS or Delivery orders) */}
                    {order.status === 'completed' && !isCounterPaidOrder && !isDeliveryOrd && (
                      <div className={`ticket-payment-row ${order.paymentMethod ? 'recorded' : 'pending'}`}>
                        <span className="ticket-payment-label">
                          {order.paymentMethod === 'cash' && 'Paid: Cash'}
                          {order.paymentMethod === 'upi' && 'Paid: UPI'}
                          {!order.paymentMethod && 'Mark Payment:'}
                        </span>
                        <div className="ticket-payment-btns">
                          <button
                            type="button"
                            onClick={() => handleSetPaymentMethod(order.id, 'cash')}
                            className={`ticket-pay-btn cash ${order.paymentMethod === 'cash' ? 'active' : ''}`}
                            id={`pay-cash-btn-${order.id}`}
                          >
                            <Banknote size={12} />
                            <span>Cash</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetPaymentMethod(order.id, 'upi')}
                            className={`ticket-pay-btn upi ${order.paymentMethod === 'upi' ? 'active' : ''}`}
                            id={`pay-upi-btn-${order.id}`}
                          >
                            <Smartphone size={12} />
                            <span>UPI</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {/* Guest Receipt Modal for printing bills */}
      {receiptOrder && (
        <ReceiptModal 
          order={
            orders.find(o => o.id === receiptOrder.id) ||
            deliveryOrders.find(o => o.id === receiptOrder.id) ||
            receiptOrder
          }
          restaurant={restaurant}
          onClose={() => setReceiptOrder(null)}
          onOrderUpdated={() => {
            setOrders(getAllOrders(currentRestaurantId));
            if (isDeliveryEnabledOutlet(currentRestaurantId)) {
              setDeliveryOrders(getLocalDeliveryOrders(currentRestaurantId));
            }
          }}
        />
      )}
    </div>
  );
}
