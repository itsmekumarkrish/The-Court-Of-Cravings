// background.js — MV3 Service Worker for Mysuru Express Swiggy & Zomato Bridge
// Syncs newly captured Swiggy/Zomato orders to Firebase RTDB (orders/delivery/<outletId>)
// with cloud + local deduplication so no order double-prints or double-counts.

const DEFAULT_SETTINGS = {
  enabled: true,
  outletId: 'mysuru-express',
  rtdbBaseUrl: 'https://court-of-cravings-default-rtdb.firebaseio.com'
};

function getLocalDateKey(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizePlatform(p) {
  return String(p || '').trim().toLowerCase() === 'zomato' ? 'zomato' : 'swiggy';
}

function computeNextPlatformToken(platform, existingOrders = []) {
  const norm = normalizePlatform(platform);
  const prefix = norm === 'zomato' ? 'ZOM' : 'SWG';
  const todayKey = getLocalDateKey(new Date());
  const todaysOrders = existingOrders.filter((o) => {
    if (!o) return false;
    if (normalizePlatform(o.platform || o.orderSource) !== norm) return false;
    return o.createdAt && getLocalDateKey(o.createdAt) === todayKey;
  });

  let maxNum = 0;
  todaysOrders.forEach((o) => {
    const match = String(o.id || '').match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  });

  const nextNum = Math.max(todaysOrders.length, maxNum) + 1;
  return `${prefix}-${String(nextNum).padStart(2, '0')}`;
}

async function getState() {
  const data = await chrome.storage.local.get([
    'settings',
    'seenPlatformOrderIds',
    'stats'
  ]);
  const settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  const seenPlatformOrderIds = data.seenPlatformOrderIds && typeof data.seenPlatformOrderIds === 'object'
    ? data.seenPlatformOrderIds
    : {};
  const todayKey = getLocalDateKey(new Date());
  const rawStats = data.stats && typeof data.stats === 'object' ? data.stats : {};
  const stats = rawStats.dateKey === todayKey
    ? rawStats
    : { dateKey: todayKey, capturedToday: 0, lastSyncAt: '', lastOrderSummary: '', lastError: '' };
  return { settings, seenPlatformOrderIds, stats };
}

async function fetchCloudDeliveryOrders(rtdbBaseUrl, outletId) {
  const url = `${rtdbBaseUrl}/orders/delivery/${encodeURIComponent(outletId)}.json`;
  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`Firebase read failed (HTTP ${resp.status})`);
  }
  const val = await resp.json();
  if (!val || typeof val !== 'object') return [];
  return Object.entries(val)
    .map(([fbKey, item]) => (item && typeof item === 'object' ? { ...item, _fbKey: item._fbKey || fbKey } : null))
    .filter(Boolean);
}

async function writeOrderToCloud(rtdbBaseUrl, outletId, orderObj) {
  const key = orderObj._fbKey || orderObj.id;
  const url = `${rtdbBaseUrl}/orders/delivery/${encodeURIComponent(outletId)}/${encodeURIComponent(key)}.json`;
  const resp = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(orderObj)
  });
  if (!resp.ok) {
    throw new Error(`Firebase write failed (HTTP ${resp.status})`);
  }
  return orderObj;
}

async function patchOrderStatusInCloud(rtdbBaseUrl, outletId, fbKeyOrId, nextStatus) {
  const url = `${rtdbBaseUrl}/orders/delivery/${encodeURIComponent(outletId)}/${encodeURIComponent(fbKeyOrId)}.json`;
  const resp = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status: nextStatus,
      updatedAt: new Date().toISOString()
    })
  });
  if (!resp.ok) {
    throw new Error(`Firebase status patch failed (HTTP ${resp.status})`);
  }
}

const STATUS_PROGRESSION_RANK = {
  new: 1,
  preparing: 2,
  ready: 3,
  completed: 4,
  cancelled: 5
};

function getSeenStatus(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  if (typeof entry === 'object' && typeof entry.status === 'string') return entry.status;
  return 'new';
}

function getSeenTimestamp(entry) {
  if (typeof entry === 'number') return entry;
  if (entry && typeof entry === 'object' && typeof entry.ts === 'number') return entry.ts;
  return 0;
}

function pruneSeenMap(seenMap) {
  const entries = Object.entries(seenMap);
  if (entries.length <= 450) return seenMap;
  entries.sort((a, b) => getSeenTimestamp(b[1]) - getSeenTimestamp(a[1]));
  return Object.fromEntries(entries.slice(0, 350));
}

async function syncOrdersToFirebase(incomingOrders, { allowDuplicateTest = false } = {}) {
  const { settings, seenPlatformOrderIds, stats } = await getState();
  if (!settings.enabled && !allowDuplicateTest) {
    return { ok: true, skipped: true, reason: 'Bridge is paused', synced: [] };
  }

  const outletId = String(settings.outletId || 'mysuru-express').trim() || 'mysuru-express';
  const rtdbBaseUrl = String(settings.rtdbBaseUrl || DEFAULT_SETTINGS.rtdbBaseUrl).replace(/\/+$/, '');
  const nextSeen = { ...seenPlatformOrderIds };
  let seenDirty = false;
  let statusUpdatedCount = 0;

  const candidates = (incomingOrders || []).filter((ord) => {
    if (!ord || !ord.platformOrderId) return false;
    if (allowDuplicateTest) return true;
    const key = `${normalizePlatform(ord.platform)}:${ord.platformOrderId}`;
    const incomingStatus = String(ord.platformStatus || 'new').toLowerCase();
    const prevSeenVal = nextSeen[key];
    if (!prevSeenVal) return true;
    const prevStatus = getSeenStatus(prevSeenVal);
    return (
      (incomingStatus === 'ready' || incomingStatus === 'completed' || incomingStatus === 'cancelled') &&
      prevStatus !== incomingStatus &&
      (STATUS_PROGRESSION_RANK[incomingStatus] || 0) > (STATUS_PROGRESSION_RANK[prevStatus] || 1)
    );
  });

  if (candidates.length === 0) {
    return { ok: true, synced: [], message: 'No new unseen orders.' };
  }

  const existingCloudOrders = await fetchCloudDeliveryOrders(rtdbBaseUrl, outletId);
  const workingList = [...existingCloudOrders];
  const synced = [];
  let lastStatusUpdateLabel = '';
  const todayKey = getLocalDateKey(new Date());

  const isSamePlatformOrder = (existing, normPlatform, platOrdId, incomingTotal = 0) => {
    if (!existing) return false;
    if (normalizePlatform(existing.platform || existing.orderSource) !== normPlatform) return false;
    const exId = String(existing.platformOrderId || '').trim();
    if (!exId) return false;
    if (exId === platOrdId) return true;
    // Match Zomato 4-digit DOM display ID (e.g. "2650") against full 10-digit API ID (e.g. "9009462650") on the same day
    if (existing.createdAt && getLocalDateKey(existing.createdAt) === todayKey) {
      const shortId = exId.length < platOrdId.length ? exId : platOrdId;
      const longId = exId.length < platOrdId.length ? platOrdId : exId;
      if (shortId.length === 4 && longId.length >= 8 && longId.endsWith(shortId)) {
        const exTotal = Number(existing.totalAmount) || 0;
        const incTotal = Number(incomingTotal) || 0;
        if (!exTotal || !incTotal || Math.abs(exTotal - incTotal) <= 1) {
          return true;
        }
      }
    }
    return false;
  };

  for (const rawOrd of candidates) {
    const normPlatform = normalizePlatform(rawOrd.platform);
    const platOrdId = String(rawOrd.platformOrderId).trim();
    const seenKey = `${normPlatform}:${platOrdId}`;
    const incomingStatus = String(rawOrd.platformStatus || 'new').toLowerCase();

    if (!allowDuplicateTest) {
      const existingOrder = workingList.find((existing) =>
        isSamePlatformOrder(existing, normPlatform, platOrdId, rawOrd.totalAmount)
      );
      if (existingOrder) {
        const curRank = STATUS_PROGRESSION_RANK[existingOrder.status || 'new'] || 1;
        const nextRank = STATUS_PROGRESSION_RANK[incomingStatus] || 1;
        if (
          (incomingStatus === 'ready' || incomingStatus === 'completed' || incomingStatus === 'cancelled') &&
          nextRank > curRank &&
          existingOrder.status !== 'completed'
        ) {
          await patchOrderStatusInCloud(rtdbBaseUrl, outletId, existingOrder._fbKey || existingOrder.id, incomingStatus);
          existingOrder.status = incomingStatus;
          statusUpdatedCount += 1;
          lastStatusUpdateLabel = `${normPlatform.toUpperCase()} #${existingOrder.id} → ${incomingStatus.toUpperCase()}`;
        }
        nextSeen[seenKey] = {
          status: existingOrder.status || incomingStatus,
          ts: Date.now()
        };
        seenDirty = true;
        continue;
      }
      // Never create brand-new Firebase orders for already-completed/ready/cancelled historical cards
      if (incomingStatus === 'ready' || incomingStatus === 'completed' || incomingStatus === 'cancelled') {
        nextSeen[seenKey] = { status: incomingStatus, ts: Date.now() };
        seenDirty = true;
        continue;
      }
      if (!Array.isArray(rawOrd.items) || rawOrd.items.length === 0) {
        continue;
      }
    }

    const tokenId = computeNextPlatformToken(normPlatform, workingList);
    let fbKey = `${todayKey}_${tokenId}`;
    if (workingList.some(o => (o._fbKey || o.id) === fbKey)) {
      fbKey = `${todayKey}_${tokenId}_${Date.now().toString(36)}`;
    }
    const orderPayload = {
      id: tokenId,
      _fbKey: fbKey,
      restaurantId: outletId,
      platform: normPlatform,
      orderSource: normPlatform,
      orderType: 'delivery',
      platformOrderId: platOrdId,
      customerName: String(rawOrd.customerName || '').trim(),
      customerPhone: String(rawOrd.customerPhone || '').trim(),
      paymentMethod: 'aggregator',
      paymentLabel: 'PREPAID ONLINE',
      items: Array.isArray(rawOrd.items) ? rawOrd.items : [],
      subtotalAmount: Math.max(0, Number(rawOrd.subtotalAmount) || Number(rawOrd.totalAmount) || 0),
      packagingCount: Number(rawOrd.packagingCount) || 0,
      packagingCharge: Math.max(0, Number(rawOrd.packagingCharge) || 0),
      discountType: null,
      discountValue: 0,
      discountAmount: 0,
      totalAmount: Math.max(0, Number(rawOrd.totalAmount) || 0),
      notes: String(rawOrd.notes || '').trim(),
      status: 'new',
      capturedBy: rawOrd.capturedSource || 'chrome-extension',
      createdAt: new Date().toISOString()
    };

    await writeOrderToCloud(rtdbBaseUrl, outletId, orderPayload);
    workingList.unshift(orderPayload);
    if (!allowDuplicateTest) {
      nextSeen[seenKey] = { status: 'new', ts: Date.now() };
      seenDirty = true;
    }
    synced.push(orderPayload);
  }

  const nextStats = { ...stats };
  if (synced.length > 0) {
    const latest = synced[synced.length - 1];
    nextStats.capturedToday = (nextStats.capturedToday || 0) + synced.length;
    nextStats.lastSyncAt = new Date().toISOString();
    nextStats.lastOrderSummary = `${latest.platform.toUpperCase()} #${latest.id} (₹${latest.totalAmount})`;
    nextStats.lastError = '';
  } else if (statusUpdatedCount > 0 && lastStatusUpdateLabel) {
    nextStats.lastSyncAt = new Date().toISOString();
    nextStats.lastOrderSummary = lastStatusUpdateLabel;
    nextStats.lastError = '';
  } else if (seenDirty && (!nextStats.lastOrderSummary || nextStats.lastOrderSummary === 'Waiting...')) {
    nextStats.lastSyncAt = new Date().toISOString();
    nextStats.lastOrderSummary = 'Connected • Orders synced';
    nextStats.lastError = '';
  }

  if (seenDirty || synced.length > 0) {
    await chrome.storage.local.set({
      seenPlatformOrderIds: pruneSeenMap(nextSeen),
      stats: nextStats
    });
  }

  if (synced.length > 0) {
    chrome.action.setBadgeText({ text: String(nextStats.capturedToday) });
    chrome.action.setBadgeBackgroundColor({ color: '#166534' });
  }

  return { ok: true, synced, statusUpdatedCount, stats: nextStats };
}

function normalizeDishMatchKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\bpieces?\b/g, 'pc')
    .replace(/\bpcs?\b/g, 'pc')
    .replace(/\bidly\b/g, 'idli')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function fetchOutletDishes(rtdbBaseUrl, outletId) {
  const pathSegment = outletId === 'court-diyanvi'
    ? 'menuOverrides/regular'
    : `menuOverrides/outlets/${encodeURIComponent(outletId)}`;
  const url = `${rtdbBaseUrl}/${pathSegment}.json`;
  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`Could not load outlet menu (HTTP ${resp.status})`);
  }
  const bucket = (await resp.json()) || {};
  const added = bucket.addedItems && typeof bucket.addedItems === 'object' ? bucket.addedItems : {};
  const edited = bucket.editedItems && typeof bucket.editedItems === 'object' ? bucket.editedItems : {};
  const deleted = bucket.deletedIds && typeof bucket.deletedIds === 'object' ? bucket.deletedIds : {};

  const dishMap = new Map();
  Object.entries(added).forEach(([id, item]) => {
    if (!deleted[id] && item && item.name) {
      dishMap.set(id, { id, ...item });
    }
  });
  Object.entries(edited).forEach(([id, patch]) => {
    if (deleted[id] || !patch) return;
    const prev = dishMap.get(id) || { id };
    const next = { ...prev, ...patch };
    if (next.name) dishMap.set(id, next);
  });
  return Array.from(dishMap.values());
}

async function syncMenuPricesToFirebase(menuItems = [], platform = 'zomato') {
  const { settings } = await getState();
  const outletId = String(settings.outletId || 'mysuru-express').trim() || 'mysuru-express';
  const rtdbBaseUrl = String(settings.rtdbBaseUrl || DEFAULT_SETTINGS.rtdbBaseUrl).replace(/\/+$/, '');
  const normPlat = normalizePlatform(platform);
  const priceField = normPlat === 'zomato' ? 'zomatoPrice' : 'swiggyPrice';

  const cleanInputs = (menuItems || [])
    .map(m => ({ name: String(m?.name || '').trim(), price: Math.round(Number(m?.price) || 0) }))
    .filter(m => m.name && m.price > 0);
  if (cleanInputs.length === 0) {
    return { ok: true, matchedCount: 0, totalFound: 0, unmatchedNames: [] };
  }

  const [outletDishes, existingPriceResp] = await Promise.all([
    fetchOutletDishes(rtdbBaseUrl, outletId),
    fetch(`${rtdbBaseUrl}/menuOverrides/deliveryPrices/${encodeURIComponent(outletId)}.json`, { cache: 'no-store' })
  ]);
  const existingMap = existingPriceResp.ok ? ((await existingPriceResp.json()) || {}) : {};
  const nextMap = existingMap && typeof existingMap === 'object' ? { ...existingMap } : {};

  const exactIndex = new Map();
  const noParenIndex = new Map();
  outletDishes.forEach((dish) => {
    const k = normalizeDishMatchKey(dish.name);
    if (k && !exactIndex.has(k)) exactIndex.set(k, dish);
    const bare = normalizeDishMatchKey(String(dish.name || '').replace(/\([^)]*\)/g, ''));
    if (bare && !noParenIndex.has(bare)) noParenIndex.set(bare, dish);
  });

  let matchedCount = 0;
  const unmatchedNames = [];
  cleanInputs.forEach((src) => {
    const k = normalizeDishMatchKey(src.name);
    const bare = normalizeDishMatchKey(src.name.replace(/\([^)]*\)/g, ''));
    let targetDish = exactIndex.get(k);
    if (!targetDish && bare) {
      targetDish = noParenIndex.get(bare);
    }
    if (!targetDish && k) {
      targetDish = outletDishes.find((d) => {
        const dk = normalizeDishMatchKey(d.name);
        return dk && (dk === k || (dk.length >= 6 && k.length >= 6 && (dk.includes(k) || k.includes(dk))));
      });
    }
    if (!targetDish?.id) {
      unmatchedNames.push(src.name);
      return;
    }
    const prevEntry = nextMap[targetDish.id] && typeof nextMap[targetDish.id] === 'object'
      ? { ...nextMap[targetDish.id] }
      : {};
    nextMap[targetDish.id] = {
      ...prevEntry,
      [priceField]: src.price
    };
    matchedCount += 1;
  });

  if (matchedCount > 0) {
    const putResp = await fetch(
      `${rtdbBaseUrl}/menuOverrides/deliveryPrices/${encodeURIComponent(outletId)}.json`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextMap)
      }
    );
    if (!putResp.ok) {
      throw new Error(`Firebase price save failed (HTTP ${putResp.status})`);
    }
  }

  return {
    ok: true,
    matchedCount,
    totalFound: cleanInputs.length,
    unmatchedNames: unmatchedNames.slice(0, 10)
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'GET_STATUS') {
    getState()
      .then((state) => sendResponse({ ok: true, ...state }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Failed to load state' }));
    return true;
  }

  if (msg.type === 'UPDATE_SETTINGS') {
    getState()
      .then(async ({ settings }) => {
        const next = {
          ...settings,
          ...(msg.settings || {})
        };
        await chrome.storage.local.set({ settings: next });
        chrome.action.setBadgeText({ text: next.enabled ? '' : 'OFF' });
        if (!next.enabled) {
          chrome.action.setBadgeBackgroundColor({ color: '#991B1B' });
        }
        sendResponse({ ok: true, settings: next });
      })
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Failed to update settings' }));
    return true;
  }

  if (msg.type === 'CAPTURE_ORDERS') {
    syncOrdersToFirebase(msg.orders || [])
      .then((res) => sendResponse(res))
      .catch(async (err) => {
        const { stats } = await getState();
        await chrome.storage.local.set({
          stats: { ...stats, lastError: err?.message || 'Sync error' }
        });
        sendResponse({ ok: false, error: err?.message || 'Failed to sync captured orders' });
      });
    return true;
  }

  if (msg.type === 'SYNC_MENU_PRICES') {
    syncMenuPricesToFirebase(msg.menuItems || [], msg.platform || 'zomato')
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Could not sync menu prices' }));
    return true;
  }

  if (msg.type === 'SEND_TEST_ORDER') {
    const plat = normalizePlatform(msg.platform);
    const stamp = String(Date.now()).slice(-6);
    const testOrder = {
      platform: plat,
      platformOrderId: `TEST-${stamp}`,
      customerName: 'Bridge Test Order',
      items: [
        { id: 'test-1', name: 'Masala Dosa (Test)', price: 1, quantity: 1 }
      ],
      subtotalAmount: 1,
      packagingCharge: 0,
      totalAmount: 1,
      notes: 'Extension Test Slip — Safe to delete after check',
      capturedSource: 'extension-test'
    };
    syncOrdersToFirebase([testOrder], { allowDuplicateTest: true })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Test order failed' }));
    return true;
  }

  return false;
});
