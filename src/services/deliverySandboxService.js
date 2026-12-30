// deliverySandboxService.js - Live Swiggy & Zomato order + price storage synced with Firebase RTDB
// with instant localStorage + BroadcastChannel caching for zero-lag counter & kitchen workflows.
import { rtdb } from './firebaseConfig';
import { ref, onValue, set, update, remove, get } from 'firebase/database';

const DELIVERY_ORDERS_PREFIX = 'mfc_local_delivery_orders_v1_';
const DELIVERY_PRICES_PREFIX = 'mfc_local_delivery_prices_v1_';
const DELIVERY_AUTOPRINT_PREFIX = 'coc_delivery_autoprint_v1_';
const DELIVERY_AUTOPRINTED_IDS_PREFIX = 'coc_delivery_autoprinted_ids_v1_';
const DELIVERY_CHANNEL_NAME = 'mfc_local_delivery_channel_v1';

export function isDeliveryEnabledOutlet(outletId) {
  return Boolean(outletId) && outletId !== 'court-diyanvi';
}

export function getDeliveryAutoPrintKey(outletId = 'mysuru-express') {
  return `${DELIVERY_AUTOPRINT_PREFIX}${outletId || 'mysuru-express'}`;
}

export function readStoredDeliveryAutoPrint(outletId = 'mysuru-express') {
  if (typeof window === 'undefined') return true;
  const raw = localStorage.getItem(getDeliveryAutoPrintKey(outletId));
  return raw !== 'false';
}

export function setStoredDeliveryAutoPrint(outletId = 'mysuru-express', enabled = true) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getDeliveryAutoPrintKey(outletId), enabled ? 'true' : 'false');
  } catch (err) {
    console.warn('Could not persist delivery auto-print preference:', err);
  }
  const detail = { type: 'autoprint', outletId };
  window.dispatchEvent(new CustomEvent('local-delivery-updated', { detail }));
  if (deliveryChannel) {
    try {
      deliveryChannel.postMessage(detail);
    } catch {
      // Ignore BroadcastChannel post error
    }
  }
}

export function getDeliveryOrderSignatureKey(orderOrId = '') {
  if (orderOrId && typeof orderOrId === 'object') {
    const baseId = String(orderOrId.id || '').trim();
    if (!baseId) return '';
    const platId = String(orderOrId.platformOrderId || '').trim();
    const created = String(orderOrId.createdAt || '').trim();
    if (platId || created) {
      return `${baseId}::${platId}::${created}`;
    }
    return baseId;
  }
  return String(orderOrId || '').trim();
}

/**
 * Claim a brand-new delivery order for automatic KOT printing across open POS/Delivery tabs.
 * Returns true only once per unique order signature (id + platformOrderId + createdAt) so
 * deleted/next-day token reuse (e.g. ZOM-01, ZOM-02) never blocks fresh orders, while open
 * tabs in the same browser never double-print the same order.
 */
export function isDeliveryOrderAutoPrinted(outletId = 'mysuru-express', orderOrId = '') {
  const cleanKey = getDeliveryOrderSignatureKey(orderOrId);
  if (!cleanKey || typeof window === 'undefined') return false;
  const key = `${DELIVERY_AUTOPRINTED_IDS_PREFIX}${outletId || 'mysuru-express'}`;
  try {
    const raw = localStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) && list.some(entry => entry && entry.id === cleanKey);
  } catch {
    return false;
  }
}

export function claimDeliveryOrderAutoPrint(outletId = 'mysuru-express', orderOrId = '') {
  const cleanKey = getDeliveryOrderSignatureKey(orderOrId);
  if (!cleanKey || typeof window === 'undefined') return false;
  const key = `${DELIVERY_AUTOPRINTED_IDS_PREFIX}${outletId || 'mysuru-express'}`;
  try {
    const raw = localStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    if (safeList.some(entry => entry && entry.id === cleanKey)) {
      return false;
    }
    const nextList = [{ id: cleanKey, ts: Date.now() }, ...safeList].slice(0, 200);
    localStorage.setItem(key, JSON.stringify(nextList));
    return true;
  } catch {
    return true;
  }
}

export function playDeliveryBellSound() {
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

function sanitizeForRtdb(value) {
  if (Array.isArray(value)) {
    return value.map(item => sanitizeForRtdb(item)).filter(item => item !== undefined);
  }
  if (value && typeof value === 'object') {
    const out = {};
    Object.entries(value).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = sanitizeForRtdb(v);
      }
    });
    return out;
  }
  return value === undefined ? null : value;
}

function getOrdersRtdbPath(outletId = 'mysuru-express') {
  return `orders/delivery/${outletId || 'mysuru-express'}`;
}

function getPricesRtdbPath(outletId = 'mysuru-express') {
  return `menuOverrides/deliveryPrices/${outletId || 'mysuru-express'}`;
}

function sortDeliveryOrdersNewest(orders = []) {
  return [...orders].sort((a, b) => {
    const ta = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });
}

function writeOrdersCacheOnly(orders, outletId = 'mysuru-express') {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getOrdersStorageKey(outletId), JSON.stringify(orders));
  } catch (err) {
    console.warn('Could not cache delivery orders:', err);
  }
}

function writePricesCacheOnly(priceMap, outletId = 'mysuru-express') {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getPricesStorageKey(outletId), JSON.stringify(priceMap));
  } catch (err) {
    console.warn('Could not cache delivery price map:', err);
  }
}

let deliveryChannel = null;
try {
  if (typeof window !== 'undefined' && window.BroadcastChannel) {
    deliveryChannel = new BroadcastChannel(DELIVERY_CHANNEL_NAME);
  }
} catch {
  // Ignore BroadcastChannel unavailability
}

function getOrdersStorageKey(outletId = 'mysuru-express') {
  return `${DELIVERY_ORDERS_PREFIX}${outletId}`;
}

function getPricesStorageKey(outletId = 'mysuru-express') {
  return `${DELIVERY_PRICES_PREFIX}${outletId}`;
}

export function normalizeDeliveryPlatform(platform) {
  return String(platform || '').trim().toLowerCase() === 'zomato' ? 'zomato' : 'swiggy';
}

export function isDeliveryOrder(order) {
  if (!order) return false;
  const src = String(order.orderSource || order.platform || '').trim().toLowerCase();
  return order.orderType === 'delivery' || src === 'swiggy' || src === 'zomato';
}

export function getOrderPaymentChannel(order) {
  const src = String(order?.orderSource || order?.platform || '').trim().toLowerCase();
  if (src === 'swiggy') return 'swiggy';
  if (src === 'zomato') return 'zomato';
  if (order?.paymentMethod === 'cash') return 'cash';
  if (order?.paymentMethod === 'upi') return 'upi';
  return 'unmarked';
}

export function getOrderPaymentLabel(order) {
  const ch = getOrderPaymentChannel(order);
  if (ch === 'swiggy') return 'SWIGGY';
  if (ch === 'zomato') return 'ZOMATO';
  if (ch === 'cash') return 'CASH';
  if (ch === 'upi') return 'UPI';
  return 'UNMARKED';
}

const migratingBareKeysInFlight = new Set();

/**
 * Safeguard against older Chrome extensions overwriting past-day bare token keys (ZOM-01..):
 * Moves any strictly past-day record stored under a bare key into YYYY-MM-DD_<id> before
 * a new day's token can overwrite it.
 */
export async function archivePastDayBareDeliveryKeys(outletId = 'mysuru-express', ordersList = []) {
  if (!Array.isArray(ordersList) || ordersList.length === 0) return 0;
  const todayKey = getLocalDateKey(new Date());
  const existingKeys = new Set(ordersList.map(o => String(o?._fbKey || o?.id || '').trim()).filter(Boolean));
  const pathBase = getOrdersRtdbPath(outletId);
  let migratedCount = 0;

  for (const ord of ordersList) {
    const oldKey = String(ord?._fbKey || '').trim();
    if (!oldKey || /^\d{4}-\d{2}-\d{2}_/.test(oldKey) || !ord?.createdAt) continue;
    const ordDateKey = getLocalDateKey(ord.createdAt);
    if (!ordDateKey || ordDateKey >= todayKey) continue;

    const flightKey = `${outletId}:${oldKey}`;
    if (migratingBareKeysInFlight.has(flightKey)) continue;
    migratingBareKeysInFlight.add(flightKey);

    try {
      let targetKey = `${ordDateKey}_${ord.id || oldKey}`;
      if (existingKeys.has(targetKey)) {
        targetKey = `${targetKey}_${Date.now().toString(36)}`;
      }
      const nextPayload = sanitizeForRtdb({ ...ord, _fbKey: targetKey });
      const putUrl = `https://court-of-cravings-default-rtdb.firebaseio.com/${pathBase}/${encodeURIComponent(targetKey)}.json`;
      const putResp = await fetch(putUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextPayload)
      });
      if (putResp.ok) {
        existingKeys.add(targetKey);
        const delUrl = `https://court-of-cravings-default-rtdb.firebaseio.com/${pathBase}/${encodeURIComponent(oldKey)}.json`;
        await fetch(delUrl, { method: 'DELETE' }).catch(() => {});
        migratedCount += 1;
      }
    } catch {
      // Non-fatal; retry on next snapshot
    } finally {
      migratingBareKeysInFlight.delete(flightKey);
    }
  }
  return migratedCount;
}

export async function syncDeliveryOrdersFromCloud(outletId = 'mysuru-express') {
  const path = getOrdersRtdbPath(outletId);
  try {
    let val;
    try {
      const snap = await Promise.race([
        get(ref(rtdb, path)),
        new Promise((_, reject) => setTimeout(() => reject(new Error('RTDB SDK timeout')), 2200))
      ]);
      val = snap.val();
    } catch {
      const restResp = await fetch(`https://court-of-cravings-default-rtdb.firebaseio.com/${path}.json`, { cache: 'no-store' });
      if (!restResp.ok) throw new Error(`HTTP ${restResp.status}`);
      val = await restResp.json();
    }
    const list = val && typeof val === 'object'
      ? sortDeliveryOrdersNewest(
          Object.entries(val)
            .map(([fbKey, item]) => (item && typeof item === 'object' ? { ...item, _fbKey: item._fbKey || fbKey } : null))
            .filter(Boolean)
        )
      : [];
    writeOrdersCacheOnly(list, outletId);
    archivePastDayBareDeliveryKeys(outletId, list).catch(() => {});
    return list;
  } catch (err) {
    console.warn('Could not sync delivery orders from Firebase RTDB:', err?.message || err);
    return getLocalDeliveryOrders(outletId);
  }
}

export function getLocalDeliveryOrders(outletId = 'mysuru-express') {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getOrdersStorageKey(outletId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalDeliveryOrders(orders, outletId = 'mysuru-express') {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getOrdersStorageKey(outletId), JSON.stringify(orders));
  } catch (err) {
    console.warn('Could not save local delivery orders:', err);
  }
  const detail = { type: 'orders', outletId };
  window.dispatchEvent(new CustomEvent('local-delivery-updated', { detail }));
  if (deliveryChannel) {
    try {
      deliveryChannel.postMessage(detail);
    } catch {
      // Ignore BroadcastChannel post error
    }
  }
}

export function getLocalDateKey(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getNextPlatformToken(platform, existingOrders) {
  const norm = normalizeDeliveryPlatform(platform);
  const prefix = norm === 'zomato' ? 'ZOM' : 'SWG';
  const todayKey = getLocalDateKey(new Date());
  const todaysPlatformOrders = existingOrders.filter(o => {
    if (normalizeDeliveryPlatform(o.platform || o.orderSource) !== norm) return false;
    return o.createdAt && getLocalDateKey(o.createdAt) === todayKey;
  });

  let maxNum = 0;
  todaysPlatformOrders.forEach(o => {
    const match = String(o.id || '').match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  });

  const nextNum = Math.max(todaysPlatformOrders.length, maxNum) + 1;
  return `${prefix}-${String(nextNum).padStart(2, '0')}`;
}

export function placeLocalDeliveryOrder({
  restaurantId = 'mysuru-express',
  platform = 'swiggy',
  platformOrderId = '',
  customerName = '',
  customerPhone = '',
  items = [],
  totalAmount = 0,
  subtotalAmount = null,
  packagingCharge = 0,
  packagingCount = 0,
  discountType = null,
  discountValue = 0,
  discountAmount = 0,
  notes = '',
  status = 'preparing',
  isSampleDemo = false
}) {
  const normPlatform = normalizeDeliveryPlatform(platform);
  const existing = getLocalDeliveryOrders(restaurantId);
  const tokenId = getNextPlatformToken(normPlatform, existing);
  const todayKey = getLocalDateKey(new Date());
  const fbKey = `${todayKey}_${tokenId}_${Date.now().toString(36)}`;
  const cleanSubtotal = subtotalAmount !== null && subtotalAmount !== undefined
    ? Number(subtotalAmount)
    : Number(totalAmount);

  const newOrder = {
    id: tokenId,
    _fbKey: fbKey,
    restaurantId,
    platform: normPlatform,
    orderSource: normPlatform,
    orderType: 'delivery',
    platformOrderId: String(platformOrderId || '').trim(),
    customerName: String(customerName || '').trim(),
    customerPhone: String(customerPhone || '').trim(),
    paymentMethod: 'aggregator',
    paymentLabel: 'PREPAID ONLINE',
    items,
    subtotalAmount: cleanSubtotal,
    packagingCount: Number(packagingCount) || 0,
    packagingCharge: Number(packagingCharge) || 0,
    discountType: discountAmount > 0 ? discountType : null,
    discountValue: discountAmount > 0 ? Number(discountValue) || 0 : 0,
    discountAmount: Math.max(0, Number(discountAmount) || 0),
    totalAmount: Math.max(0, Number(totalAmount) || 0),
    notes: String(notes || '').trim(),
    status,
    ...(isSampleDemo ? { isSampleDemo: true } : {}),
    createdAt: new Date().toISOString()
  };

  saveLocalDeliveryOrders([newOrder, ...existing], restaurantId);
  try {
    set(ref(rtdb, `${getOrdersRtdbPath(restaurantId)}/${fbKey}`), sanitizeForRtdb(newOrder)).catch((err) => {
      console.warn('Could not sync delivery order to Firebase RTDB:', err?.message || err);
    });
  } catch (err) {
    console.warn('Delivery order Firebase write skipped:', err?.message || err);
  }
  return newOrder;
}

export function seedSampleDeliveryOrders(outletId = 'mysuru-express') {
  const existing = getLocalDeliveryOrders(outletId);
  const now = Date.now();
  const samples = [
    {
      id: 'SWG-901',
      restaurantId: outletId,
      platform: 'swiggy',
      orderSource: 'swiggy',
      orderType: 'delivery',
      platformOrderId: '198472610',
      customerName: 'Karthik Rao',
      customerPhone: '+91 98*** **412',
      paymentMethod: 'aggregator',
      paymentLabel: 'PREPAID ONLINE',
      items: [
        { id: 'demo-1', name: 'Masala Dosa', price: 95, quantity: 2 },
        { id: 'demo-2', name: 'Filter Coffee', price: 35, quantity: 2 },
        { id: 'delivery-packaging', name: 'Packaging Box', price: 10, quantity: 2 }
      ],
      subtotalAmount: 280,
      packagingCount: 2,
      packagingCharge: 20,
      discountAmount: 0,
      totalAmount: 280,
      notes: 'Make dosas crispy, pack chutney separately',
      status: 'new',
      isSampleDemo: true,
      createdAt: new Date(now - 90 * 1000).toISOString()
    },
    {
      id: 'ZOM-902',
      restaurantId: outletId,
      platform: 'zomato',
      orderSource: 'zomato',
      orderType: 'delivery',
      platformOrderId: '5401928374',
      customerName: 'Ananya Sharma',
      customerPhone: '+91 97*** **809',
      paymentMethod: 'aggregator',
      paymentLabel: 'PREPAID ONLINE',
      items: [
        { id: 'demo-3', name: 'Idli Vada Combo', price: 80, quantity: 2 },
        { id: 'demo-4', name: 'Veg Manchow Soup', price: 120, quantity: 1 },
        { id: 'delivery-packaging', name: 'Packaging Box', price: 10, quantity: 1 }
      ],
      subtotalAmount: 290,
      packagingCount: 1,
      packagingCharge: 10,
      discountAmount: 0,
      totalAmount: 290,
      notes: 'Less spicy soup, add extra sambar',
      status: 'preparing',
      isSampleDemo: true,
      createdAt: new Date(now - 7 * 60 * 1000).toISOString()
    },
    {
      id: 'SWG-903',
      restaurantId: outletId,
      platform: 'swiggy',
      orderSource: 'swiggy',
      orderType: 'delivery',
      platformOrderId: '198471902',
      customerName: 'Praveen Gowda',
      customerPhone: '+91 99*** **215',
      paymentMethod: 'aggregator',
      paymentLabel: 'PREPAID ONLINE',
      items: [
        { id: 'demo-5', name: 'Gobi Fried Rice', price: 150, quantity: 1 },
        { id: 'demo-6', name: 'Paneer Momos (Fried)', price: 140, quantity: 1 }
      ],
      subtotalAmount: 290,
      packagingCount: 0,
      packagingCharge: 0,
      discountAmount: 0,
      totalAmount: 290,
      notes: 'Rider arrived at counter',
      status: 'ready',
      isSampleDemo: true,
      createdAt: new Date(now - 13 * 60 * 1000).toISOString()
    }
  ];

  const existingIds = new Set(existing.map(o => o.id));
  const newSamples = samples.filter(s => !existingIds.has(s.id));
  const merged = [...newSamples, ...existing];
  saveLocalDeliveryOrders(merged, outletId);
  newSamples.forEach(s => {
    try {
      set(ref(rtdb, `${getOrdersRtdbPath(outletId)}/${s.id}`), sanitizeForRtdb(s)).catch(() => {});
    } catch {
      // Ignore Firebase demo sync error
    }
  });
  return merged;
}

function resolveDeliveryOrderTarget(orderOrId, existing = []) {
  if (orderOrId && typeof orderOrId === 'object') {
    const fbKey = String(orderOrId._fbKey || orderOrId.id || '').trim();
    const id = String(orderOrId.id || fbKey).trim();
    return { fbKey, id };
  }
  const clean = String(orderOrId || '').trim();
  const match = existing.find(o => o && (o._fbKey === clean || o.id === clean));
  return {
    fbKey: String(match?._fbKey || match?.id || clean).trim(),
    id: String(match?.id || clean).trim()
  };
}

export function updateLocalDeliveryOrderStatus(orderOrId, nextStatus, outletId = 'mysuru-express') {
  const existing = getLocalDeliveryOrders(outletId);
  const { fbKey, id: targetId } = resolveDeliveryOrderTarget(orderOrId, existing);
  if (!fbKey) return;
  const updatedAt = new Date().toISOString();
  const updated = existing.map(o => {
    const rowKey = String(o?._fbKey || o?.id || '').trim();
    return rowKey === fbKey || (!o?._fbKey && o?.id === targetId)
      ? { ...o, status: nextStatus, updatedAt }
      : o;
  });
  saveLocalDeliveryOrders(updated, outletId);
  const path = `${getOrdersRtdbPath(outletId)}/${fbKey}`;
  const patchPayload = { status: nextStatus, updatedAt };
  const patchViaRest = () => {
    fetch(`https://court-of-cravings-default-rtdb.firebaseio.com/${path}.json`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patchPayload)
    }).catch((err) => {
      console.warn('REST status sync fallback failed:', err?.message || err);
    });
  };
  try {
    Promise.race([
      update(ref(rtdb, path), patchPayload),
      new Promise((_, reject) => setTimeout(() => reject(new Error('RTDB update timeout')), 2200))
    ]).catch(() => {
      patchViaRest();
    });
  } catch {
    patchViaRest();
  }
}

export function archiveDeliveryOrderFromBoard(orderOrId, outletId = 'mysuru-express') {
  if (orderOrId && typeof orderOrId === 'object' && orderOrId.isSampleDemo) {
    deleteLocalDeliveryOrder(orderOrId, outletId);
    return;
  }
  const existing = getLocalDeliveryOrders(outletId);
  const { fbKey, id: targetId } = resolveDeliveryOrderTarget(orderOrId, existing);
  if (!fbKey) return;
  const updatedAt = new Date().toISOString();
  const updated = existing.map(o => {
    const rowKey = String(o?._fbKey || o?.id || '').trim();
    return rowKey === fbKey || (!o?._fbKey && o?.id === targetId)
      ? { ...o, clearedFromBoard: true, updatedAt }
      : o;
  });
  saveLocalDeliveryOrders(updated, outletId);
  const path = `${getOrdersRtdbPath(outletId)}/${fbKey}`;
  const patchPayload = { clearedFromBoard: true, updatedAt };
  try {
    update(ref(rtdb, path), patchPayload).catch(() => {
      fetch(`https://court-of-cravings-default-rtdb.firebaseio.com/${path}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patchPayload)
      }).catch(() => {});
    });
  } catch {
    // Ignore Firebase archive error
  }
}

export function deleteLocalDeliveryOrder(orderOrId, outletId = 'mysuru-express') {
  const existing = getLocalDeliveryOrders(outletId);
  const { fbKey, id: targetId } = resolveDeliveryOrderTarget(orderOrId, existing);
  if (!fbKey) return;
  const filtered = existing.filter(o => {
    const rowKey = String(o?._fbKey || o?.id || '').trim();
    return rowKey !== fbKey && (Boolean(o?._fbKey) || o?.id !== targetId);
  });
  saveLocalDeliveryOrders(filtered, outletId);
  try {
    remove(ref(rtdb, `${getOrdersRtdbPath(outletId)}/${fbKey}`)).catch(() => {});
  } catch {
    // Ignore Firebase delete error
  }
}

export function clearLocalDeliveryOrders(outletId = 'mysuru-express') {
  saveLocalDeliveryOrders([], outletId);
  try {
    remove(ref(rtdb, getOrdersRtdbPath(outletId))).catch(() => {});
  } catch {
    // Ignore Firebase clear error
  }
}

export function clearCompletedDeliveryOrders(outletId = 'mysuru-express') {
  const existing = getLocalDeliveryOrders(outletId);
  const updatedAt = new Date().toISOString();
  const clearedTargets = existing
    .filter(o => o && o.status === 'completed' && !o.clearedFromBoard)
    .map(o => String(o._fbKey || o.id || '').trim())
    .filter(Boolean);
  if (clearedTargets.length === 0) return;

  // Archive from active Order Hub board ONLY — never delete completed orders from Firebase Reports/Statement
  const updated = existing.map(o => (
    o && o.status === 'completed'
      ? { ...o, clearedFromBoard: true, updatedAt }
      : o
  ));
  saveLocalDeliveryOrders(updated, outletId);
  clearedTargets.forEach((fbKey) => {
    const path = `${getOrdersRtdbPath(outletId)}/${fbKey}`;
    try {
      update(ref(rtdb, path), { clearedFromBoard: true, updatedAt }).catch(() => {
        fetch(`https://court-of-cravings-default-rtdb.firebaseio.com/${path}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clearedFromBoard: true, updatedAt })
        }).catch(() => {});
      });
    } catch {
      // Ignore Firebase archive error
    }
  });
}

// =========================================================================
// PER-DISH SEPARATE SWIGGY & ZOMATO PRICING (LOCAL ONLY)
// =========================================================================

export function getLocalDeliveryPriceMap(outletId = 'mysuru-express') {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(getPricesStorageKey(outletId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalDeliveryPriceMap(priceMap, outletId = 'mysuru-express') {
  if (typeof window === 'undefined') return;
  const clean = priceMap && typeof priceMap === 'object' ? priceMap : {};
  try {
    localStorage.setItem(getPricesStorageKey(outletId), JSON.stringify(clean));
  } catch (err) {
    console.warn('Could not save local delivery price map:', err);
  }
  try {
    set(ref(rtdb, getPricesRtdbPath(outletId)), sanitizeForRtdb(clean)).catch((err) => {
      console.warn('Could not sync delivery prices to Firebase RTDB:', err?.message || err);
    });
  } catch {
    // Ignore Firebase write error
  }
  const detail = { type: 'prices', outletId };
  window.dispatchEvent(new CustomEvent('local-delivery-updated', { detail }));
  if (deliveryChannel) {
    try {
      deliveryChannel.postMessage(detail);
    } catch {
      // Ignore BroadcastChannel post error
    }
  }
}

export function setDishDeliveryPrice(dishId, { swiggyPrice, zomatoPrice }, outletId = 'mysuru-express') {
  if (!dishId) return {};
  const map = getLocalDeliveryPriceMap(outletId);
  const prev = map[dishId] && typeof map[dishId] === 'object' ? map[dishId] : {};
  const nextEntry = { ...prev };

  if (swiggyPrice !== undefined) {
    const n = Number(swiggyPrice);
    if (swiggyPrice === '' || swiggyPrice === null || !Number.isFinite(n) || n <= 0) {
      delete nextEntry.swiggyPrice;
    } else {
      nextEntry.swiggyPrice = Math.round(n);
    }
  }

  if (zomatoPrice !== undefined) {
    const n = Number(zomatoPrice);
    if (zomatoPrice === '' || zomatoPrice === null || !Number.isFinite(n) || n <= 0) {
      delete nextEntry.zomatoPrice;
    } else {
      nextEntry.zomatoPrice = Math.round(n);
    }
  }

  const nextMap = { ...map };
  if (nextEntry.swiggyPrice || nextEntry.zomatoPrice) {
    nextMap[dishId] = nextEntry;
  } else {
    delete nextMap[dishId];
  }

  saveLocalDeliveryPriceMap(nextMap, outletId);
  return nextMap;
}

export function applyBulkDeliveryMarkup({
  dishes = [],
  platform = 'both', // 'swiggy' | 'zomato' | 'both'
  percentMarkup = 0,
  roundTo = 5,
  outletId = 'mysuru-express'
}) {
  const map = getLocalDeliveryPriceMap(outletId);
  const nextMap = { ...map };
  const pct = Number(percentMarkup) || 0;
  const step = Math.max(1, Number(roundTo) || 1);

  dishes.forEach(dish => {
    const base = Number(dish?.price) || 0;
    if (!dish?.id || base <= 0) return;
    const raw = base * (1 + pct / 100);
    const rounded = step > 1 ? Math.ceil(raw / step) * step : Math.round(raw);
    const prev = nextMap[dish.id] && typeof nextMap[dish.id] === 'object' ? { ...nextMap[dish.id] } : {};

    if (platform === 'swiggy' || platform === 'both') {
      prev.swiggyPrice = rounded;
    }
    if (platform === 'zomato' || platform === 'both') {
      prev.zomatoPrice = rounded;
    }
    nextMap[dish.id] = prev;
  });

  saveLocalDeliveryPriceMap(nextMap, outletId);
  return nextMap;
}

export function getDishDeliveryPricing(dish, platform = 'swiggy', priceMap = {}) {
  const norm = normalizeDeliveryPlatform(platform);
  const counterPrice = Number(dish?.price) || 0;
  const entry = priceMap && dish?.id ? priceMap[dish.id] : null;
  const customPrice = entry ? Number(entry[`${norm}Price`]) : NaN;
  const hasCustomPrice = Number.isFinite(customPrice) && customPrice > 0;
  return {
    price: hasCustomPrice ? customPrice : counterPrice,
    counterPrice,
    hasCustomPrice
  };
}

export function computeTodayDeliveryStats(orders = []) {
  const todayStr = new Date().toDateString();
  const todayList = orders.filter(
    o => !o.createdAt || new Date(o.createdAt).toDateString() === todayStr
  );
  const validToday = todayList.filter(o => o.status !== 'cancelled');
  const swiggy = validToday.filter(o => (o.platform || o.orderSource) === 'swiggy');
  const zomato = validToday.filter(o => (o.platform || o.orderSource) === 'zomato');
  const swiggyTotal = swiggy.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);
  const zomatoTotal = zomato.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);
  return {
    todayCount: validToday.length,
    totalRevenue: swiggyTotal + zomatoTotal,
    packagingTotal: validToday.reduce((s, o) => s + (Number(o.packagingCharge) || 0), 0),
    newCount: todayList.filter(o => o.status === 'new').length,
    preparingCount: todayList.filter(o => !o.status || o.status === 'preparing').length,
    readyCount: todayList.filter(o => o.status === 'ready').length,
    completedCount: todayList.filter(o => o.status === 'completed').length,
    cancelledCount: todayList.filter(o => o.status === 'cancelled').length,
    swiggyCount: swiggy.length,
    swiggyTotal,
    zomatoCount: zomato.length,
    zomatoTotal
  };
}

export function subscribeToLocalDelivery(outletId, onUpdate) {
  if (typeof window === 'undefined' || !onUpdate) return () => {};

  const emitSnapshot = (source = 'local') => {
    onUpdate({
      orders: getLocalDeliveryOrders(outletId),
      priceMap: getLocalDeliveryPriceMap(outletId),
      autoPrintEnabled: readStoredDeliveryAutoPrint(outletId),
      source
    });
  };

  const handleCustom = (e) => {
    if (!e?.detail?.outletId || e.detail.outletId === outletId) {
      emitSnapshot('local');
    }
  };

  const handleStorage = (e) => {
    if (
      e.key === getOrdersStorageKey(outletId) ||
      e.key === getPricesStorageKey(outletId) ||
      e.key === getDeliveryAutoPrintKey(outletId)
    ) {
      emitSnapshot('storage');
    }
  };

  const handleChannel = (e) => {
    if (!e?.data?.outletId || e.data.outletId === outletId) {
      emitSnapshot('channel');
    }
  };

  window.addEventListener('local-delivery-updated', handleCustom);
  window.addEventListener('storage', handleStorage);
  if (deliveryChannel) {
    deliveryChannel.addEventListener('message', handleChannel);
  }

  let unsubOrders = null;
  let unsubPrices = null;
  try {
    unsubOrders = onValue(
      ref(rtdb, getOrdersRtdbPath(outletId)),
      (snapshot) => {
        const val = snapshot.val();
        const remoteList = val && typeof val === 'object'
          ? sortDeliveryOrdersNewest(
              Object.entries(val)
                .map(([fbKey, item]) => (item && typeof item === 'object' ? { ...item, _fbKey: item._fbKey || fbKey } : null))
                .filter(Boolean)
            )
          : [];
        writeOrdersCacheOnly(remoteList, outletId);
        archivePastDayBareDeliveryKeys(outletId, remoteList).catch(() => {});
        onUpdate({
          orders: remoteList,
          priceMap: getLocalDeliveryPriceMap(outletId),
          autoPrintEnabled: readStoredDeliveryAutoPrint(outletId),
          source: 'firebase'
        });
      },
      (err) => {
        console.warn('Delivery orders RTDB listener fallback to local:', err?.message || err);
      }
    );

    unsubPrices = onValue(
      ref(rtdb, getPricesRtdbPath(outletId)),
      (snapshot) => {
        const val = snapshot.val();
        const remoteMap = val && typeof val === 'object' ? val : {};
        writePricesCacheOnly(remoteMap, outletId);
        onUpdate({
          orders: getLocalDeliveryOrders(outletId),
          priceMap: remoteMap,
          autoPrintEnabled: readStoredDeliveryAutoPrint(outletId),
          source: 'firebase'
        });
      },
      (err) => {
        console.warn('Delivery price map RTDB listener fallback to local:', err?.message || err);
      }
    );
  } catch (err) {
    console.warn('Delivery Firebase subscription init failed:', err?.message || err);
  }

  return () => {
    window.removeEventListener('local-delivery-updated', handleCustom);
    window.removeEventListener('storage', handleStorage);
    if (deliveryChannel) {
      deliveryChannel.removeEventListener('message', handleChannel);
    }
    if (typeof unsubOrders === 'function') unsubOrders();
    if (typeof unsubPrices === 'function') unsubPrices();
  };
}

function flattenAllDeliveryOrders(val) {
  if (!val || typeof val !== 'object') return [];
  const all = [];
  Object.entries(val).forEach(([outletKey, outletMap]) => {
    if (!outletMap || typeof outletMap !== 'object') return;
    Object.values(outletMap).forEach((item) => {
      if (item && typeof item === 'object') {
        all.push({
          ...item,
          restaurantId: item.restaurantId || outletKey
        });
      }
    });
  });
  return sortDeliveryOrdersNewest(all);
}

export async function syncAllDeliveryOrdersFromCloud() {
  try {
    let val;
    try {
      const snap = await Promise.race([
        get(ref(rtdb, 'orders/delivery')),
        new Promise((_, reject) => setTimeout(() => reject(new Error('RTDB SDK timeout')), 2200))
      ]);
      val = snap.val();
    } catch {
      const restResp = await fetch('https://court-of-cravings-default-rtdb.firebaseio.com/orders/delivery.json', { cache: 'no-store' });
      if (!restResp.ok) throw new Error(`HTTP ${restResp.status}`);
      val = await restResp.json();
    }
    return flattenAllDeliveryOrders(val);
  } catch (err) {
    console.warn('Could not sync all delivery orders:', err?.message || err);
    return [];
  }
}

export function subscribeToAllDeliveryOrders(onUpdate) {
  if (typeof window === 'undefined' || !onUpdate) return () => {};
  let unsub = null;
  try {
    unsub = onValue(
      ref(rtdb, 'orders/delivery'),
      (snapshot) => {
        onUpdate(flattenAllDeliveryOrders(snapshot.val()));
      },
      (err) => {
        console.warn('All delivery orders RTDB listener fallback:', err?.message || err);
      }
    );
  } catch (err) {
    console.warn('All delivery orders listener init failed:', err?.message || err);
  }
  return () => {
    if (typeof unsub === 'function') unsub();
  };
}
