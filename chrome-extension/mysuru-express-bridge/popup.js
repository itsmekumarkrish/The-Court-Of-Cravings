// popup.js — Controls & live diagnostics for Mysuru Express Bridge

const toggleEnabled = document.getElementById('toggleEnabled');
const outletInput = document.getElementById('outletInput');
const saveOutletBtn = document.getElementById('saveOutletBtn');
const tabStatusBox = document.getElementById('tabStatusBox');
const capturedTodayEl = document.getElementById('capturedToday');
const lastOrderSummaryEl = document.getElementById('lastOrderSummary');
const scanTabBtn = document.getElementById('scanTabBtn');
const syncMenuBtn = document.getElementById('syncMenuBtn');
const testSwiggyBtn = document.getElementById('testSwiggyBtn');
const testZomatoBtn = document.getElementById('testZomatoBtn');
const openHubBtn = document.getElementById('openHubBtn');
const feedbackMsg = document.getElementById('feedbackMsg');

function setFeedback(text, kind = '') {
  feedbackMsg.textContent = text || '';
  feedbackMsg.className = `feedback ${kind}`.trim();
}

function sendBgMessage(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (res) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      resolve(res || { ok: false });
    });
  });
}

async function refreshStatus() {
  const res = await sendBgMessage({ type: 'GET_STATUS' });
  if (res.ok) {
    toggleEnabled.checked = Boolean(res.settings?.enabled);
    outletInput.value = res.settings?.outletId || 'mysuru-express';
    capturedTodayEl.textContent = String(res.stats?.capturedToday || 0);
    lastOrderSummaryEl.textContent = res.stats?.lastOrderSummary || 'Waiting...';
    if (res.stats?.lastError) {
      setFeedback(res.stats.lastError, 'error');
    }
  }

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    const url = (tab && tab.url) || '';
    if (/swiggy\.com/i.test(url)) {
      tabStatusBox.textContent = 'Swiggy tab active — ready to capture live orders.';
      tabStatusBox.className = 'status-box ok';
    } else if (/zomato\.com/i.test(url)) {
      tabStatusBox.textContent = 'Zomato tab active — ready to capture live orders.';
      tabStatusBox.className = 'status-box ok';
    } else {
      tabStatusBox.textContent = 'Open Swiggy Partner or Zomato Partner tab to capture live orders.';
      tabStatusBox.className = 'status-box';
    }
  });
}

toggleEnabled.addEventListener('change', async () => {
  const res = await sendBgMessage({
    type: 'UPDATE_SETTINGS',
    settings: { enabled: toggleEnabled.checked }
  });
  setFeedback(res.ok ? (toggleEnabled.checked ? 'Live capture enabled.' : 'Capture paused.') : res.error, res.ok ? 'success' : 'error');
});

saveOutletBtn.addEventListener('click', async () => {
  const outletId = outletInput.value.trim() || 'mysuru-express';
  const res = await sendBgMessage({
    type: 'UPDATE_SETTINGS',
    settings: { outletId }
  });
  setFeedback(res.ok ? `Target outlet saved: ${outletId}` : res.error, res.ok ? 'success' : 'error');
});

scanTabBtn.addEventListener('click', () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || !tab.id) {
      setFeedback('No active Chrome tab found.', 'error');
      return;
    }
    chrome.tabs.sendMessage(tab.id, { type: 'SCAN_ACTIVE_TAB' }, async (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        setFeedback('Open a logged-in Swiggy or Zomato Partner tab first (refresh once after installing extension).', 'error');
        return;
      }
      if (Array.isArray(res.orders) && res.orders.length > 0) {
        const bgRes = await sendBgMessage({ type: 'CAPTURE_ORDERS', orders: res.orders });
        await refreshStatus();
        if (!bgRes?.ok) {
          setFeedback(bgRes?.error || 'Could not sync scanned orders.', 'error');
          return;
        }
        const added = bgRes.synced?.length || 0;
        const updated = bgRes.statusUpdatedCount || 0;
        setFeedback(
          added > 0 || updated > 0
            ? `Synced ${added} new order(s) and ${updated} status update(s) from ${res.platform}!`
            : `Checked ${res.detectedCount} order(s) on ${res.platform} — already up to date.`,
          'success'
        );
        return;
      }
      await refreshStatus();
      setFeedback(
        `No active order cards detected yet on ${res.platform || 'this page'}.`,
        'success'
      );
    });
  });
});

syncMenuBtn.addEventListener('click', () => {
  syncMenuBtn.disabled = true;
  setFeedback('Reading Menu prices from active Zomato/Swiggy tab...');
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || !tab.id) {
      syncMenuBtn.disabled = false;
      setFeedback('No active Chrome tab found.', 'error');
      return;
    }
    chrome.tabs.sendMessage(tab.id, { type: 'SCAN_ZOMATO_MENU' }, async (scanRes) => {
      if (chrome.runtime.lastError || !scanRes?.ok) {
        syncMenuBtn.disabled = false;
        setFeedback('Open Zomato Partner → Menu tab first (and refresh once after loading extension).', 'error');
        return;
      }
      if (!scanRes.menuItems || scanRes.menuItems.length === 0) {
        syncMenuBtn.disabled = false;
        setFeedback('No dish prices found yet — click "Menu" in Zomato left sidebar, scroll through categories, and try again.', 'error');
        return;
      }
      const syncRes = await sendBgMessage({
        type: 'SYNC_MENU_PRICES',
        platform: scanRes.platform || 'zomato',
        menuItems: scanRes.menuItems
      });
      syncMenuBtn.disabled = false;
      if (!syncRes?.ok) {
        setFeedback(syncRes?.error || 'Could not save synced prices.', 'error');
        return;
      }
      setFeedback(
        `Synced ${syncRes.matchedCount} of ${syncRes.totalFound} ${scanRes.platform || 'Zomato'} dish prices to POS!`,
        syncRes.matchedCount > 0 ? 'success' : 'error'
      );
    });
  });
});

async function handleTestOrder(platform) {
  testSwiggyBtn.disabled = true;
  testZomatoBtn.disabled = true;
  setFeedback(`Sending ₹1 test ${platform} order to POS...`);
  const res = await sendBgMessage({ type: 'SEND_TEST_ORDER', platform });
  testSwiggyBtn.disabled = false;
  testZomatoBtn.disabled = false;
  if (res.ok && res.synced?.length > 0) {
    await refreshStatus();
    setFeedback(`Sent #${res.synced[0].id}! Check Counter POS / Printer & Reports.`, 'success');
  } else {
    setFeedback(res.error || 'Could not send test order.', 'error');
  }
}

testSwiggyBtn.addEventListener('click', () => handleTestOrder('swiggy'));
testZomatoBtn.addEventListener('click', () => handleTestOrder('zomato'));

openHubBtn.addEventListener('click', () => {
  const outletId = encodeURIComponent(outletInput.value.trim() || 'mysuru-express');
  chrome.tabs.create({ url: `https://myfoodcart-hub.vercel.app/?outlet=${outletId}&view=delivery` });
});

refreshStatus();
