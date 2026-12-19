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
  return Object.values(val).filter(Boolean);
}

async function writeOrderToCloud(rtdbBaseUrl, outletId, orderObj) {
  const url = `${rtdbBaseUrl}/orders/delivery/${encodeURIComponent(outletId)}/${encodeURIComponent(orderObj.id)}.json`;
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

function pruneSeenMap(seenMap) {
  const entries = Object.entries(seenMap);
  if (entries.length <= 450) return seenMap;
  entries.sort((a, b) => (b[1] || 0) - (a[1] || 0));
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

  const candidates = (incomingOrders || []).filter((ord) => {
    if (!ord || !ord.platformOrderId) return false;
    if (allowDuplicateTest) return true;
    const key = `${normalizePlatform(ord.platform)}:${ord.platformOrderId}`;
    return !nextSeen[key];
  });

  if (candidates.length === 0) {
    return { ok: true, synced: [], message: 'No new unseen orders.' };
  }

  const existingCloudOrders = await fetchCloudDeliveryOrders(rtdbBaseUrl, outletId);
  const workingList = [...existingCloudOrders];
  const synced = [];

  for (const rawOrd of candidates) {
    const normPlatform = normalizePlatform(rawOrd.platform);
    const platOrdId = String(rawOrd.platformOrderId).trim();
    const seenKey = `${normPlatform}:${platOrdId}`;

    if (!allowDuplicateTest) {
      const alreadyInCloud = workingList.some(
        (existing) =>
          normalizePlatform(existing.platform || existing.orderSource) === normPlatform &&
          String(existing.platformOrderId || '').trim() === platOrdId
      );
      if (alreadyInCloud) {
        nextSeen[seenKey] = Date.now();
        continue;
      }
    }

    const tokenId = computeNextPlatformToken(normPlatform, workingList);
    const orderPayload = {
      id: tokenId,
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
      nextSeen[seenKey] = Date.now();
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
  }

  await chrome.storage.local.set({
    seenPlatformOrderIds: pruneSeenMap(nextSeen),
    stats: nextStats
  });

  if (synced.length > 0) {
    chrome.action.setBadgeText({ text: String(nextStats.capturedToday) });
    chrome.action.setBadgeBackgroundColor({ color: '#166534' });
  }

  return { ok: true, synced, stats: nextStats };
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
