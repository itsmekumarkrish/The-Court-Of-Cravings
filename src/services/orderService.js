// orderService.js - Per-outlet isolated order management for Myfoodcart outlets

const PRIMARY_OUTLET_ID = 'court-diyanvi';
const STORAGE_KEY = 'court_of_cravings_orders_v4';
const OUTLET_STORAGE_PREFIX = 'mfc_outlet_orders_v1_';
const OFFLINE_QUEUE_STORAGE_KEY = 'mfc_offline_order_queue_v1';
const LEGACY_STORAGE_KEYS = ['court_of_cravings_orders_v3'];
const CHANNEL_NAME = 'court_of_cravings_channel_v4';

const INITIAL_ORDERS = [];

import { rtdb } from './firebaseConfig';
import { ref, onValue, set, update, remove, get } from 'firebase/database';

function getStorageKey(outletId = null) {
  return outletId ? `${OUTLET_STORAGE_PREFIX}${outletId}` : STORAGE_KEY;
}

function getOrderFirebasePath(order) {
  if (order?._fbPath) return order._fbPath;
  const key = order?._fbKey || order?.id;
  if (order?.restaurantId && order.restaurantId !== PRIMARY_OUTLET_ID) {
    return `orders/byOutlet/${order.restaurantId}/${key}`;
  }
  return `orders/${key}`;
}

let channel = null;
try {
  if (typeof window !== 'undefined' && window.BroadcastChannel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
  }
} catch {
  // Fallback
}

let lastSyncStatus = 'connecting'; // 'connecting' | 'connected' | 'permission_denied' | 'error'
const syncStatusListeners = new Set();

function notifySyncStatus(status) {
  lastSyncStatus = status;
  syncStatusListeners.forEach(fn => {
    try {
      fn(status);
    } catch {
      // Ignore listener errors
    }
  });
}

export function getSyncStatus() {
  return lastSyncStatus;
}

export function subscribeToSyncStatus(listener) {
  syncStatusListeners.add(listener);
  listener(lastSyncStatus);
  return () => syncStatusListeners.delete(listener);
}

const offlineCountListeners = new Set();
let isFirebaseConnected = false;
let isFlushingOfflineQueue = false;

function readOfflineQueue() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function notifyOfflineCountListeners(queue) {
  offlineCountListeners.forEach((fn) => {
    try {
      fn(queue.length);
    } catch {
      // Ignore listener errors
    }
  });
}

function writeOfflineQueue(queue) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(queue));
    notifyOfflineCountListeners(queue);
  } catch {
    // Ignore storage quota issues
  }
}

export function getPendingOfflineSyncCount(outletId = null) {
  const queue = readOfflineQueue();
  if (!outletId) return queue.length;
  return queue.filter((item) => !item.outletId || item.outletId === outletId).length;
}

export function subscribeToPendingOfflineSync(listener, outletId = null) {
  const wrapped = () => listener(getPendingOfflineSyncCount(outletId));
  offlineCountListeners.add(wrapped);
  wrapped();
  return () => offlineCountListeners.delete(wrapped);
}

function enqueueOfflineMutation({ op, outletId = null, orderId = null, fbPath, payload = null }) {
  if (typeof window === 'undefined' || !fbPath) return null;
  const queuedAt = Date.now();
  const queue = readOfflineQueue();
  let nextQueue = [...queue];
  const entryId = op === 'multiPatch' ? `multi:${queuedAt}:${Math.random().toString(36).slice(2, 6)}` : `${op}:${fbPath}`;

  if (op === 'set') {
    nextQueue = nextQueue.filter((item) => item.fbPath !== fbPath);
    nextQueue.push({ id: entryId, op: 'set', outletId, orderId, fbPath, payload, queuedAt });
  } else if (op === 'patch') {
    const setIdx = nextQueue.findIndex((item) => item.op === 'set' && item.fbPath === fbPath);
    if (setIdx >= 0) {
      nextQueue[setIdx] = {
        ...nextQueue[setIdx],
        payload: { ...nextQueue[setIdx].payload, ...payload },
        queuedAt
      };
      writeOfflineQueue(nextQueue);
      return nextQueue[setIdx];
    }
    const patchIdx = nextQueue.findIndex((item) => item.op === 'patch' && item.fbPath === fbPath);
    if (patchIdx >= 0) {
      nextQueue[patchIdx] = {
        ...nextQueue[patchIdx],
        payload: { ...nextQueue[patchIdx].payload, ...payload },
        queuedAt
      };
      writeOfflineQueue(nextQueue);
      return nextQueue[patchIdx];
    }
    nextQueue.push({ id: entryId, op: 'patch', outletId, orderId, fbPath, payload, queuedAt });
  } else if (op === 'delete') {
    const hadUnsyncedSet = nextQueue.some((item) => item.op === 'set' && item.fbPath === fbPath);
    nextQueue = nextQueue.filter((item) => item.fbPath !== fbPath);
    if (hadUnsyncedSet) {
      writeOfflineQueue(nextQueue);
      return null;
    }
    nextQueue.push({ id: entryId, op: 'delete', outletId, orderId, fbPath, payload: null, queuedAt });
  } else if (op === 'multiPatch') {
    nextQueue.push({ id: entryId, op: 'multiPatch', outletId, orderId: null, fbPath, payload, queuedAt });
  }

  writeOfflineQueue(nextQueue);
  return { id: entryId, queuedAt };
}

function removeOfflineMutation(entryId, startedAt = Date.now()) {
  if (typeof window === 'undefined' || !entryId) return;
  const queue = readOfflineQueue();
  const nextQueue = queue.filter((item) => !(item.id === entryId && item.queuedAt <= startedAt));
  if (nextQueue.length !== queue.length) {
    writeOfflineQueue(nextQueue);
  }
}

function applyOfflineQueueToOrders(cloudOrders, outletId = null) {
  const queue = readOfflineQueue();
  if (queue.length === 0) return cloudOrders;
  const relevant = outletId
    ? queue.filter((item) => !item.outletId || item.outletId === outletId)
    : queue;
  if (relevant.length === 0) return cloudOrders;

  let merged = [...cloudOrders];
  relevant.forEach((item) => {
    if (item.op === 'set' && item.payload) {
      const exists = merged.some(
        (o) =>
          (item.payload._fbKey && o._fbKey === item.payload._fbKey) ||
          (o.id === item.orderId && (!item.outletId || o.restaurantId === item.outletId))
      );
      if (!exists) {
        merged.unshift(item.payload);
      }
    } else if (item.op === 'patch' && item.payload) {
      merged = merged.map((o) =>
        o._fbPath === item.fbPath || (o.id === item.orderId && (!item.outletId || o.restaurantId === item.outletId))
          ? { ...o, ...item.payload }
          : o
      );
    } else if (item.op === 'delete') {
      merged = merged.filter(
        (o) => !(o._fbPath === item.fbPath || (o.id === item.orderId && (!item.outletId || o.restaurantId === item.outletId)))
      );
    } else if (item.op === 'multiPatch' && item.payload) {
      const patchedPaths = new Set(Object.keys(item.payload).map((k) => `orders/${k.replace(/\/dismissedFromKitchen$/, '')}`));
      merged = merged.map((o) =>
        patchedPaths.has(getOrderFirebasePath(o)) ? { ...o, dismissedFromKitchen: true } : o
      );
    }
  });

  merged.sort((a, b) => (Date.parse(b?.createdAt || '') || 0) - (Date.parse(a?.createdAt || '') || 0));
  return merged;
}

export async function flushOfflineOrderQueue() {
  if (typeof window === 'undefined' || isFlushingOfflineQueue) return 0;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
  const initialQueue = readOfflineQueue();
  if (initialQueue.length === 0) return 0;

  isFlushingOfflineQueue = true;
  let flushedCount = 0;
  try {
    for (const item of initialQueue) {
      try {
        if (item.op === 'set' && item.payload) {
          await set(ref(rtdb, item.fbPath), item.payload);
        } else if (item.op === 'patch' && item.payload) {
          await update(ref(rtdb, item.fbPath), item.payload);
        } else if (item.op === 'delete') {
          await remove(ref(rtdb, item.fbPath));
        } else if (item.op === 'multiPatch' && item.payload) {
          await update(ref(rtdb, 'orders'), item.payload);
        }
        removeOfflineMutation(item.id, item.queuedAt);
        flushedCount++;
        notifySyncStatus('connected');
      } catch (err) {
        console.warn('Offline queue sync paused:', err?.message);
        if (err?.message?.toLowerCase().includes('permission_denied')) {
          notifySyncStatus('permission_denied');
        }
        break;
      }
    }
    if (flushedCount > 0) {
      window.dispatchEvent(new CustomEvent('coc-orders-updated'));
    }
  } finally {
    isFlushingOfflineQueue = false;
  }
  return flushedCount;
}

if (typeof window !== 'undefined') {
  try {
    onValue(ref(rtdb, '.info/connected'), (snap) => {
      isFirebaseConnected = Boolean(snap.val());
      if (isFirebaseConnected) {
        notifySyncStatus('connected');
        flushOfflineOrderQueue();
      }
    });
  } catch {
    // ignore connection listener error
  }
  window.addEventListener('online', () => {
    flushOfflineOrderQueue();
  });
  setInterval(() => {
    if (isFirebaseConnected && readOfflineQueue().length > 0) {
      flushOfflineOrderQueue();
    }
  }, 20000);
}

function normalizeFirebaseOrders(val, scopeOutletId = null) {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val
      .map((item, idx) => (item && typeof item === 'object'
        ? {
            ...item,
            _fbKey: item._fbKey || String(idx),
            _fbPath: item._fbPath || `orders/${item._fbKey || idx}`
          }
        : null))
      .filter(Boolean);
  }

  // Direct subscription to /orders/byOutlet/<outletId>
  if (scopeOutletId && scopeOutletId !== PRIMARY_OUTLET_ID) {
    return Object.entries(val)
      .map(([key, item]) => (item && typeof item === 'object'
        ? {
            ...item,
            restaurantId: item.restaurantId || scopeOutletId,
            _fbKey: key,
            _fbPath: `orders/byOutlet/${scopeOutletId}/${key}`
          }
        : null))
      .filter(Boolean);
  }

  // Root /orders snapshot (contains legacy flat entries + orders/byOutlet/<outletId>/*)
  const list = [];
  Object.entries(val).forEach(([key, item]) => {
    if (!item || typeof item !== 'object') return;
    if (key === 'byOutlet') {
      Object.entries(item).forEach(([outId, outOrders]) => {
        if (!outOrders || typeof outOrders !== 'object') return;
        Object.entries(outOrders).forEach(([fbKey, orderItem]) => {
          if (orderItem && typeof orderItem === 'object') {
            list.push({
              ...orderItem,
              restaurantId: orderItem.restaurantId || outId,
              _fbKey: fbKey,
              _fbPath: `orders/byOutlet/${outId}/${fbKey}`
            });
          }
        });
      });
      return;
    }
    if (Array.isArray(item.items) || item.id) {
      list.push({
        ...item,
        _fbKey: key,
        _fbPath: `orders/${key}`
      });
    }
  });

  const sorted = (scopeOutletId === PRIMARY_OUTLET_ID
    ? list.filter(o => o.restaurantId === PRIMARY_OUTLET_ID)
    : list
  ).sort((a, b) => (Date.parse(b?.createdAt || '') || 0) - (Date.parse(a?.createdAt || '') || 0));
  return sorted;
}

const memoryOrdersStore = new Map();
const pendingCacheTimers = new Map();

function safeCacheOrders(storageKey, orders) {
  const safeList = Array.isArray(orders) ? orders : [];
  memoryOrdersStore.set(storageKey, safeList);
  if (typeof window === 'undefined') return;

  // Schedule compact localStorage backup asynchronously so 2,000+ orders never stall UI rendering.
  const prevTimer = pendingCacheTimers.get(storageKey);
  if (prevTimer) clearTimeout(prevTimer);

  const timer = setTimeout(() => {
    pendingCacheTimers.delete(storageKey);
    try {
      const compactLimit = storageKey === STORAGE_KEY ? 150 : 250;
      const ordered = safeList.length > compactLimit
        ? [...safeList].sort((a, b) => (Date.parse(b?.createdAt || '') || 0) - (Date.parse(a?.createdAt || '') || 0))
        : safeList;
      const subset = ordered.length > compactLimit ? ordered.slice(0, compactLimit) : ordered;
      localStorage.setItem(storageKey, JSON.stringify(subset));
    } catch {
      try {
        LEGACY_STORAGE_KEYS.forEach(oldKey => localStorage.removeItem(oldKey));
        if (storageKey !== STORAGE_KEY) {
          localStorage.removeItem(STORAGE_KEY);
        }
        const recent = safeList.slice(0, 60);
        localStorage.setItem(storageKey, JSON.stringify(recent));
      } catch {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // Ignore unrecoverable storage quota errors; RAM cache remains complete
        }
      }
    }
  }, 0);
  pendingCacheTimers.set(storageKey, timer);
}

export function getAllOrders(outletId = null) {
  const storageKey = getStorageKey(outletId);
  if (memoryOrdersStore.has(storageKey)) {
    return memoryOrdersStore.get(storageKey);
  }
  if (typeof window === 'undefined') return INITIAL_ORDERS;
  try {
    LEGACY_STORAGE_KEYS.forEach(oldKey => localStorage.removeItem(oldKey));
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      safeCacheOrders(storageKey, INITIAL_ORDERS);
      return INITIAL_ORDERS;
    }
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : INITIAL_ORDERS;
    memoryOrdersStore.set(storageKey, list);
    return list;
  } catch (err) {
    console.error('Failed to load orders', err);
    return INITIAL_ORDERS;
  }
}

function persistLocalOrders(orders, outletId = null) {
  const storageKey = getStorageKey(outletId);
  safeCacheOrders(storageKey, orders);
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('coc-orders-updated'));
  if (channel) {
    try {
      channel.postMessage({ type: 'ORDERS_UPDATED', outletId: outletId || 'all', timestamp: Date.now() });
    } catch {
      // Ignore BroadcastChannel error
    }
  }
}

function mirrorUpdateToAllOrdersStore(updatedOrder, removedId = null) {
  if (typeof window === 'undefined') return;
  try {
    let allList = memoryOrdersStore.get(STORAGE_KEY);
    if (!Array.isArray(allList)) {
      const rawAll = localStorage.getItem(STORAGE_KEY);
      if (!rawAll) return;
      allList = JSON.parse(rawAll);
    }
    if (!Array.isArray(allList)) return;
    let nextAll;
    if (removedId) {
      nextAll = allList.filter(o => o.id !== removedId || (updatedOrder && o.restaurantId !== updatedOrder.restaurantId));
    } else if (updatedOrder) {
      const exists = allList.some(o => o.id === updatedOrder.id && o.restaurantId === updatedOrder.restaurantId);
      nextAll = exists
        ? allList.map(o => (o.id === updatedOrder.id && o.restaurantId === updatedOrder.restaurantId ? updatedOrder : o))
        : [updatedOrder, ...allList];
    } else {
      return;
    }
    safeCacheOrders(STORAGE_KEY, nextAll);
  } catch {
    // Ignore cache mirror failure
  }
}

export function saveOrders(orders) {
  if (typeof window === 'undefined') return;
  try {
    persistLocalOrders(orders);
    // Push full map keyed by _fbKey or id when bulk-saving
    const payload = {};
    orders.forEach(o => {
      const key = o._fbKey || o.id;
      payload[key] = { ...o, _fbKey: key };
    });
    set(ref(rtdb, 'orders'), payload)
      .then(() => notifySyncStatus('connected'))
      .catch(err => {
        console.warn('Cloud DB sync note:', err.message);
        if (err.message?.toLowerCase().includes('permission_denied')) {
          notifySyncStatus('permission_denied');
        }
      });
  } catch (err) {
    console.error('Failed to save orders', err);
  }
}

export function isHDOrder(order) {
  return order?.orderType === 'hd';
}

export function placeOrder({
  restaurantId = PRIMARY_OUTLET_ID,
  items,
  totalAmount,
  subtotalAmount = null,
  discountType = null,
  discountValue = 0,
  discountAmount = 0,
  notes = '',
  orderType = 'regular',
  paymentMethod = null,
  status = null,
  dismissedFromKitchen = false,
  orderSource = 'qr',
  skipKitchenAutoPrint = false,
  parcelCount = 0,
  parcelCharge = 0
}) {
  const currentOrders = getAllOrders(restaurantId);
  const activeIds = new Set(currentOrders.map(o => o.id));
  let nextToken = Math.floor(100 + Math.random() * 900);
  let attempts = 0;
  while (activeIds.has(String(nextToken)) && attempts < 50) {
    nextToken = Math.floor(100 + Math.random() * 900);
    attempts++;
  }

  const fbKey = `${Date.now()}_${nextToken}`;
  const fbPath = `orders/byOutlet/${restaurantId}/${fbKey}`;
  const isHd = orderType === 'hd';
  const resolvedStatus = status || (isHd ? 'completed' : 'new');
  const cleanDiscountAmount = Math.max(0, Number(discountAmount) || 0);
  const cleanDiscountValue = Math.max(0, Number(discountValue) || 0);
  const cleanSubtotalAmount = Number(subtotalAmount);
  const newOrder = {
    id: `${nextToken}`,
    _fbKey: fbKey,
    _fbPath: fbPath,
    restaurantId,
    orderType: isHd ? 'hd' : 'regular',
    orderSource,
    status: resolvedStatus,
    ...(dismissedFromKitchen ? { dismissedFromKitchen: true } : {}),
    ...(skipKitchenAutoPrint ? { skipKitchenAutoPrint: true } : {}),
    ...(parcelCount > 0 ? { parcelCount, parcelCharge } : {}),
    ...(cleanDiscountAmount > 0
      ? {
          subtotalAmount: Number.isFinite(cleanSubtotalAmount) && cleanSubtotalAmount > 0
            ? cleanSubtotalAmount
            : totalAmount + cleanDiscountAmount,
          discountType: discountType === 'percent' ? 'percent' : 'flat',
          discountValue: cleanDiscountValue,
          discountAmount: cleanDiscountAmount
        }
      : {}),
    ...(paymentMethod === 'cash' || paymentMethod === 'upi' ? { paymentMethod } : {}),
    createdAt: new Date().toISOString(),
    notes: notes.trim(),
    items,
    totalAmount
  };

  const updated = [newOrder, ...currentOrders];
  persistLocalOrders(updated, restaurantId);
  mirrorUpdateToAllOrdersStore(newOrder);

  const queued = enqueueOfflineMutation({
    op: 'set',
    outletId: restaurantId,
    orderId: newOrder.id,
    fbPath,
    payload: newOrder
  });

  // Write ONLY inside this outlet's dedicated Firebase branch
  set(ref(rtdb, fbPath), newOrder)
    .then(() => {
      if (queued) removeOfflineMutation(queued.id, queued.queuedAt);
      notifySyncStatus('connected');
    })
    .catch(err => {
      console.warn('Cloud DB order write note:', err.message);
      if (err.message?.toLowerCase().includes('permission_denied')) {
        notifySyncStatus('permission_denied');
      }
    });

  playChime();
  return newOrder;
}

function patchOrderFields(orderId, patch, warnLabel = 'Cloud order update note:', outletId = null) {
  const currentOrders = getAllOrders(outletId);
  let targetOrder = null;
  const updated = currentOrders.map(order => {
    if (order.id === orderId && (!outletId || order.restaurantId === outletId)) {
      targetOrder = { ...order, ...patch };
      return targetOrder;
    }
    return order;
  });
  persistLocalOrders(updated, outletId);

  if (targetOrder) {
    mirrorUpdateToAllOrdersStore(targetOrder);
    if (!outletId && targetOrder.restaurantId) {
      const scopedOrders = getAllOrders(targetOrder.restaurantId).map(o =>
        o.id === orderId ? { ...o, ...patch } : o
      );
      persistLocalOrders(scopedOrders, targetOrder.restaurantId);
    }
    const fbPath = getOrderFirebasePath(targetOrder);
    const queued = enqueueOfflineMutation({
      op: 'patch',
      outletId: targetOrder.restaurantId || outletId,
      orderId,
      fbPath,
      payload: patch
    });
    update(ref(rtdb, fbPath), patch)
      .then(() => {
        if (queued) removeOfflineMutation(queued.id, queued.queuedAt);
        notifySyncStatus('connected');
      })
      .catch(err => {
        console.warn(warnLabel, err.message);
        if (err.message?.toLowerCase().includes('permission_denied')) {
          notifySyncStatus('permission_denied');
        }
      });
  }
}

export function updateOrderStatus(orderId, newStatus, outletId = null) {
  patchOrderFields(orderId, { status: newStatus }, 'Cloud status update note:', outletId);
}

export function updateOrderPaymentMethod(orderId, paymentMethod, outletId = null) {
  patchOrderFields(orderId, { paymentMethod }, 'Cloud payment update note:', outletId);
}

export function removeOrderFromKitchen(orderId, outletId = null) {
  patchOrderFields(orderId, { dismissedFromKitchen: true }, 'Cloud dismiss note:', outletId);
}

export function clearCompletedKitchenOrders(restaurantId = PRIMARY_OUTLET_ID) {
  const currentOrders = getAllOrders(restaurantId);
  const patchUpdates = {};
  const updated = currentOrders.map(order => {
    if (order.restaurantId === restaurantId && order.status === 'completed') {
      const next = { ...order, dismissedFromKitchen: true };
      const relPath = getOrderFirebasePath(order).replace(/^orders\//, '');
      patchUpdates[`${relPath}/dismissedFromKitchen`] = true;
      return next;
    }
    return order;
  });
  persistLocalOrders(updated, restaurantId);

  if (Object.keys(patchUpdates).length > 0) {
    const queued = enqueueOfflineMutation({
      op: 'multiPatch',
      outletId: restaurantId,
      fbPath: 'orders',
      payload: patchUpdates
    });
    update(ref(rtdb, 'orders'), patchUpdates)
      .then(() => {
        if (queued) removeOfflineMutation(queued.id, queued.queuedAt);
        notifySyncStatus('connected');
      })
      .catch(err => console.warn('Cloud clear completed note:', err.message));
  }
}

export function deleteOrder(orderId, outletId = null) {
  const currentOrders = getAllOrders(outletId);
  const target = currentOrders.find(order => order.id === orderId && (!outletId || order.restaurantId === outletId));
  const filtered = currentOrders.filter(order => !(order.id === orderId && (!outletId || order.restaurantId === outletId)));
  persistLocalOrders(filtered, outletId);

  if (target) {
    mirrorUpdateToAllOrdersStore(target, orderId);
    if (!outletId && target.restaurantId) {
      const scopedFiltered = getAllOrders(target.restaurantId).filter(o => o.id !== orderId);
      persistLocalOrders(scopedFiltered, target.restaurantId);
    }
    const fbPath = getOrderFirebasePath(target);
    const queued = enqueueOfflineMutation({
      op: 'delete',
      outletId: target.restaurantId || outletId,
      orderId,
      fbPath
    });
    remove(ref(rtdb, fbPath))
      .then(() => {
        if (queued) removeOfflineMutation(queued.id, queued.queuedAt);
        notifySyncStatus('connected');
      })
      .catch(err => console.warn('Cloud delete note:', err.message));
  }
}

export function clearOrdersForRestaurant(restaurantId) {
  const currentOrders = getAllOrders();
  const filtered = currentOrders.filter(o => o.restaurantId !== restaurantId);
  saveOrders(filtered);
  persistLocalOrders([], restaurantId);
}

export async function syncOrdersFromCloud(outletId = null) {
  const relPath = outletId && outletId !== PRIMARY_OUTLET_ID
    ? `orders/byOutlet/${outletId}`
    : 'orders';
  try {
    let val;
    try {
      const snapshot = await Promise.race([
        get(ref(rtdb, relPath)),
        new Promise((_, reject) => setTimeout(() => reject(new Error('RTDB SDK timeout')), 2200))
      ]);
      val = snapshot.val();
    } catch {
      const restResp = await fetch(`https://court-of-cravings-default-rtdb.firebaseio.com/${relPath}.json`, { cache: 'no-store' });
      if (!restResp.ok) throw new Error(`HTTP ${restResp.status}`);
      val = await restResp.json();
    }
    notifySyncStatus('connected');
    const cloudList = val ? normalizeFirebaseOrders(val, outletId) : [];
    const orderList = applyOfflineQueueToOrders(cloudList, outletId);
    persistLocalOrders(orderList, outletId);
    if (getPendingOfflineSyncCount(outletId) > 0) {
      flushOfflineOrderQueue();
    }
    return orderList;
  } catch (err) {
    console.warn('Manual cloud sync note:', err.message);
    if (err.message?.toLowerCase().includes('permission_denied')) {
      notifySyncStatus('permission_denied');
    } else {
      notifySyncStatus('error');
    }
    return getAllOrders(outletId);
  }
}

export function subscribeToOrders(callback, outletId = null) {
  const storageKey = getStorageKey(outletId);
  const handleUpdate = () => {
    callback(getAllOrders(outletId));
  };

  if (channel) {
    channel.onmessage = handleUpdate;
  }

  const handleStorage = (e) => {
    if (e.key === storageKey) {
      handleUpdate();
    }
  };
  window.addEventListener('storage', handleStorage);
  window.addEventListener('coc-orders-updated', handleUpdate);

  // Real-time Cloud listener scoped strictly to this outlet when outletId is set
  let unsubscribeFirebase = null;
  try {
    const ordersRef = outletId && outletId !== PRIMARY_OUTLET_ID
      ? ref(rtdb, `orders/byOutlet/${outletId}`)
      : ref(rtdb, 'orders');
    unsubscribeFirebase = onValue(ordersRef, (snapshot) => {
      notifySyncStatus('connected');
      const val = snapshot.val();
      const cloudList = val ? normalizeFirebaseOrders(val, outletId) : [];
      const orderList = applyOfflineQueueToOrders(cloudList, outletId);
      safeCacheOrders(storageKey, orderList);
      callback(orderList);
    }, (err) => {
      console.warn('Realtime cloud listener note:', err.message);
      if (err.message?.toLowerCase().includes('permission_denied')) {
        notifySyncStatus('permission_denied');
      } else {
        notifySyncStatus('error');
      }
    });
  } catch (fbErr) {
    console.warn('Firebase subscribe note:', fbErr);
    notifySyncStatus('error');
  }

  return () => {
    if (channel) {
      channel.onmessage = null;
    }
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('coc-orders-updated', handleUpdate);
    if (typeof unsubscribeFirebase === 'function') {
      unsubscribeFirebase();
    }
  };
}

// Web Audio Context Management & Autoplay Resumption
let sharedAudioCtx = null;

export function getAudioContext() {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtxClass) return null;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtxClass();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function unlockAudio() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  }
}

// Global user interaction listener to unlock audio automatically on mobile & desktop
if (typeof window !== 'undefined') {
  const unlockEvents = ['click', 'touchstart', 'keydown'];
  const handleFirstInteraction = () => {
    unlockAudio();
    unlockEvents.forEach(evt => window.removeEventListener(evt, handleFirstInteraction));
  };
  unlockEvents.forEach(evt => window.addEventListener(evt, handleFirstInteraction, { passive: true }));
}

// High-fidelity, crystal-clear 2-tone Restaurant POS Bell Chime
export function playChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => playChimeNotes(ctx)).catch(() => {});
    } else {
      playChimeNotes(ctx);
    }
  } catch (err) {
    console.warn('Audio chime note:', err);
  }
}

function playChimeNotes(ctx) {
  const now = ctx.currentTime;

  // Tone 1: High crisp bell (C6: 1046.5Hz + E6: 1318.5Hz)
  const osc1 = ctx.createOscillator();
  const osc1Harmonic = ctx.createOscillator();
  const gain1 = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(1046.5, now);

  osc1Harmonic.type = 'triangle';
  osc1Harmonic.frequency.setValueAtTime(1318.5, now);

  gain1.gain.setValueAtTime(0, now);
  gain1.gain.linearRampToValueAtTime(0.7, now + 0.02);
  gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

  osc1.connect(gain1);
  osc1Harmonic.connect(gain1);
  gain1.connect(ctx.destination);

  osc1.start(now);
  osc1Harmonic.start(now);
  osc1.stop(now + 0.55);
  osc1Harmonic.stop(now + 0.55);

  // Tone 2: Warm second chime (G6: 1567.9Hz) at +0.20s
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();

  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(1567.9, now + 0.20);

  gain2.gain.setValueAtTime(0, now + 0.20);
  gain2.gain.linearRampToValueAtTime(0.85, now + 0.22);
  gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

  osc2.connect(gain2);
  gain2.connect(ctx.destination);

  osc2.start(now + 0.20);
  osc2.stop(now + 0.85);
}

const VOICE_PREF_KEY = 'court_kitchen_voice_v1';

export const VOICE_OPTIONS = [
  { id: 'female-warm', label: '👩 Warm Female Voice', shortLabel: 'Warm Female' },
  { id: 'indian-accent', label: '🇮🇳 Indian Accent (en-IN)', shortLabel: 'Indian Accent' },
  { id: 'male-friendly', label: '👨 Friendly Male Voice', shortLabel: 'Friendly Male' },
  { id: 'chime-only', label: '🔔 Chime Only (No Voice)', shortLabel: 'Chime Only' }
];

export function getVoicePreference() {
  if (typeof window === 'undefined') return 'female-warm';
  try {
    return localStorage.getItem(VOICE_PREF_KEY) || 'female-warm';
  } catch {
    return 'female-warm';
  }
}

export function setVoicePreference(voiceId) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(VOICE_PREF_KEY, voiceId);
  } catch {
    // Ignore storage issues
  }
}

// Pre-warm speech synthesis voices cache
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.getVoices();
    };
  } catch {
    // Ignore
  }
}

// Speaker voice announcement with multi-voice personality support
export function speakNewOrder(text = 'New order received', forcedVoiceId = null) {
  const chosenStyle = forcedVoiceId || getVoicePreference();
  if (chosenStyle === 'chime-only') return; // Chime only, no voice announcement

  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.cancel();
      setTimeout(() => {
        const utterance = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices() || [];

        let selectedVoice = null;

        if (chosenStyle === 'indian-accent') {
          utterance.lang = 'en-IN';
          utterance.pitch = 1.02;
          utterance.rate = 0.95;
          // Look for en-IN or Indian voice profiles
          selectedVoice = voices.find(v => 
            v.lang === 'en-IN' || 
            v.name.toLowerCase().includes('india') || 
            v.name.toLowerCase().includes('veena') || 
            v.name.toLowerCase().includes('rishi') ||
            v.name.toLowerCase().includes('priya')
          );
        } else if (chosenStyle === 'male-friendly') {
          utterance.lang = 'en-US';
          utterance.pitch = 0.92;
          utterance.rate = 1.0;
          // Look for male voices
          selectedVoice = voices.find(v => 
            v.name.toLowerCase().includes('alex') || 
            v.name.toLowerCase().includes('daniel') || 
            v.name.toLowerCase().includes('male') || 
            v.name.toLowerCase().includes('david') || 
            v.name.toLowerCase().includes('george')
          );
        } else {
          // female-warm
          utterance.lang = 'en-US';
          utterance.pitch = 1.15;
          utterance.rate = 1.0;
          // Look for warm female voices
          selectedVoice = voices.find(v => 
            v.name.toLowerCase().includes('samantha') || 
            v.name.toLowerCase().includes('victoria') || 
            v.name.toLowerCase().includes('karen') || 
            v.name.toLowerCase().includes('female') || 
            v.name.toLowerCase().includes('natural') || 
            (v.lang.startsWith('en') && v.name.includes('Google'))
          );
        }

        // Fallback to any English voice
        if (!selectedVoice && voices.length > 0) {
          selectedVoice = voices.find(v => v.lang.startsWith('en')) || voices[0];
        }

        if (selectedVoice) {
          utterance.voice = selectedVoice;
        }

        utterance.volume = 1.0;
        window.speechSynthesis.speak(utterance);
      }, 70);
    }
  } catch (err) {
    console.warn('Speech synthesis note:', err);
  }
}

// Chime + Speaker Voice Alert
export function playNewOrderAlert(orderToken = null, forcedVoiceId = null) {
  unlockAudio();
  playChime();
  setTimeout(() => {
    const phrase = orderToken 
      ? `New order received. Token number ${orderToken}.` 
      : 'New order received.';
    speakNewOrder(phrase, forcedVoiceId);
  }, 400);
}
