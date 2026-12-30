// content-bridge.js (ISOLATED world)
// Collects incoming order objects from passive network hooks and DOM fallback,
// normalizes them into the Myfoodcart schema, and sends them to background.js.

(function () {
  if (window.__mfcContentBridgeInstalled) return;
  window.__mfcContentBridgeInstalled = true;

  const IGNORED_STATUS_RE = /(settled|archived|past)/i;
  const ACTIVE_STATUS_RE = /(new|incoming|pending|created|placed|unconfirmed|accept|preparing|confirmed|cooking)/i;

  const localSeenStatuses = new Map();
  const capturedMenuCatalog = new Map();
  let lastDomScanAt = 0;

  function mapRawStatusToLifecycle(rawStatus) {
    const s = String(rawStatus || '').trim();
    if (!s) return '';
    if (/(cancelled|canceled|rejected|expired)/i.test(s)) return 'cancelled';
    if (/(delivered|completed|picked[\s_-]*up|dispatched|out[\s_-]*for[\s_-]*delivery|handed)/i.test(s)) return 'completed';
    if (/(food[\s_-]*ready|order[\s_-]*ready|ready[\s_-]*for[\s_-]*pickup|\bready\b|prepared)/i.test(s)) return 'ready';
    if (/(preparing|accepted|confirmed|cooking|in[\s_-]*kitchen)/i.test(s)) return 'preparing';
    if (/(new|incoming|pending|created|placed|unconfirmed)/i.test(s)) return 'new';
    return '';
  }

  function parseRgbColor(colorStr) {
    const m = String(colorStr || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    const alpha = m[4] === undefined ? 1 : Number(m[4]);
    return {
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
      a: Number.isFinite(alpha) ? alpha : 1
    };
  }

  function colorLuminance(rgb) {
    if (!rgb) return 255;
    return 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
  }

  function detectActiveTabStatusHint() {
    const tabs = Array.from(document.querySelectorAll('button, [role="tab"], a, div, span'));
    const tabMatches = [];
    for (let i = 0; i < tabs.length; i += 1) {
      const el = tabs[i];
      const txt = (el.innerText || '').trim();
      if (!txt || txt.length > 35) continue;
      const m = txt.match(/^(Preparing|Ready|Picked\s*up|New|Dispatched|Cancelled)(?:\s*\(\s*\d+\s*\))?$/i);
      if (!m) continue;
      const status = mapRawStatusToLifecycle(m[1]);
      if (!status) continue;

      const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
      const bg = cs ? parseRgbColor(cs.backgroundColor) : null;
      const fg = cs ? parseRgbColor(cs.color) : null;
      const hasOpaqueBg = Boolean(bg && bg.a > 0.2);
      const isDarkBg = hasOpaqueBg && colorLuminance(bg) < 185;
      const isLightText = Boolean(fg && fg.a > 0.2 && colorLuminance(fg) > 190);
      const hasSelectedAttr = el.getAttribute('aria-selected') === 'true' || /\b(active|selected)\b/i.test(String(el.className || ''));

      let score = 0;
      if (isDarkBg) score += 4;
      if (isLightText) score += 3;
      if (hasSelectedAttr) score += 2;
      if (score > 0) {
        tabMatches.push({ status, score, hasCount: /\(\s*\d+\s*\)/.test(txt) });
      }
    }
    if (tabMatches.length === 0) return '';
    tabMatches.sort((a, b) => (b.score - a.score) || (Number(b.hasCount) - Number(a.hasCount)));
    return tabMatches[0].status;
  }

  function detectPlatform() {
    const host = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
    if (host.includes('zomato.com')) return 'zomato';
    if (host.includes('swiggy.com')) return 'swiggy';
    return '';
  }

  function toNumber(val, fallback = 0) {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string') {
      const cleaned = val.replace(/[^0-9.-]/g, '');
      const parsed = Number(cleaned);
      if (Number.isFinite(parsed)) return parsed;
    }
    return fallback;
  }

  function normalizeItemList(rawItems) {
    if (!Array.isArray(rawItems)) return [];
    const out = [];
    rawItems.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') return;
      const name = String(
        raw.name ||
        raw.item_name ||
        raw.itemName ||
        raw.dishName ||
        raw.dish_name ||
        raw.title ||
        ''
      ).trim();
      if (!name) return;

      const qty = Math.max(1, Math.round(toNumber(raw.quantity ?? raw.qty ?? raw.count, 1)));
      const unitOrLinePrice = toNumber(
        raw.unit_price ?? raw.unitPrice ?? raw.price ?? raw.base_price ?? raw.final_price ?? raw.total ?? raw.amount,
        0
      );
      const unitPrice = unitOrLinePrice > 0
        ? (raw.total && !raw.unit_price && !raw.price && qty > 1 ? Math.round(unitOrLinePrice / qty) : Math.round(unitOrLinePrice))
        : 0;

      const variants = Array.isArray(raw.variants)
        ? raw.variants.map(v => v && (v.name || v.title)).filter(Boolean)
        : [];
      const addons = Array.isArray(raw.addons)
        ? raw.addons.map(a => a && (a.name || a.title)).filter(Boolean)
        : [];
      const suffixParts = [...variants, ...addons];
      const fullName = suffixParts.length > 0 ? `${name} (${suffixParts.join(', ')})` : name;

      out.push({
        id: String(raw.id || raw.item_id || raw.itemId || `ext-${idx + 1}`),
        name: fullName,
        price: Math.max(0, unitPrice),
        quantity: qty
      });
    });
    return out;
  }

  function isLikelyOrderObject(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    const hasId = Boolean(
      obj.order_id || obj.orderId || obj.display_id || obj.displayId || obj.order_number || obj.orderNumber || obj.tab_id || obj.tabId || obj.short_id || obj.shortId || obj.reference_id || obj.referenceId
    );
    const rawItems = obj.items || obj.order_items || obj.orderItems || obj.dishes || obj.cart_items || obj.cartItems || obj.order_dishes || obj.orderDishes || obj.menu_items || obj.menuItems;
    return hasId && Array.isArray(rawItems) && rawItems.length > 0;
  }

  function extractOrdersFromJson(root, platform) {
    const found = [];
    const queue = [{ node: root, depth: 0 }];
    const visited = new Set();

    while (queue.length > 0 && found.length < 25) {
      const { node, depth } = queue.shift();
      if (!node || typeof node !== 'object' || depth > 11) continue;
      if (visited.has(node)) continue;
      visited.add(node);

      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i += 1) {
          queue.push({ node: node[i], depth: depth + 1 });
        }
        continue;
      }

      if (isLikelyOrderObject(node)) {
        const statusRaw = String(
          node.order_status || node.orderStatus || node.status || node.state || node.tab || ''
        ).trim();
        if (statusRaw && IGNORED_STATUS_RE.test(statusRaw)) {
          continue;
        }
        const mappedStatus = mapRawStatusToLifecycle(statusRaw);
        if (statusRaw && !ACTIVE_STATUS_RE.test(statusRaw) && !mappedStatus) {
          continue;
        }

        const rawId = String(
          node.display_id || node.displayId || node.short_id || node.shortId || node.order_id || node.orderId || node.order_number || node.orderNumber || node.tab_id || node.tabId || ''
        ).trim();
        const items = normalizeItemList(
          node.items || node.order_items || node.orderItems || node.dishes || node.cart_items || node.cartItems || node.order_dishes || node.orderDishes || node.menu_items || node.menuItems
        );
        if (!rawId || items.length === 0) continue;

        const computedSubtotal = items.reduce((s, it) => s + it.price * it.quantity, 0);
        const packagingCharge = Math.max(0, Math.round(toNumber(
          node.packaging_charge ?? node.packagingCharge ?? node.packing_charges ?? 0,
          0
        )));
        const rawTotal = toNumber(
          node.order_total ?? node.orderTotal ?? node.total_amount ?? node.totalAmount ?? node.net_amount ?? node.total ?? node.payable_amount,
          0
        );
        const totalAmount = rawTotal > 0 ? Math.round(rawTotal) : Math.max(0, computedSubtotal + packagingCharge);

        const customerObj = node.customer || node.user || {};
        const customerName = String(
          node.customer_name || node.customerName || customerObj.name || customerObj.first_name || ''
        ).trim();
        const notes = String(
          node.cooking_instructions || node.cookingInstructions || node.instructions || node.notes || node.order_notes || ''
        ).trim();

        found.push({
          platform,
          platformOrderId: rawId.replace(/^#/, ''),
          customerName,
          items,
          subtotalAmount: computedSubtotal > 0 ? computedSubtotal : totalAmount,
          packagingCharge,
          totalAmount,
          notes,
          platformStatus: mappedStatus || 'new',
          capturedSource: 'network-json'
        });
        continue;
      }

      const statusOnlyId = String(
        node.display_id || node.displayId || node.short_id || node.shortId || node.order_id || node.orderId || node.order_number || node.orderNumber || node.tab_id || node.tabId || ''
      ).trim();
      const statusOnlyRaw = String(
        node.order_status || node.orderStatus || node.status || node.state || node.tab || ''
      ).trim();
      const statusOnlyMapped = mapRawStatusToLifecycle(statusOnlyRaw);
      if (statusOnlyId && (statusOnlyMapped === 'ready' || statusOnlyMapped === 'completed' || statusOnlyMapped === 'cancelled')) {
        found.push({
          platform,
          platformOrderId: statusOnlyId.replace(/^#/, ''),
          customerName: '',
          items: [],
          subtotalAmount: 0,
          packagingCharge: 0,
          totalAmount: 0,
          notes: '',
          platformStatus: statusOnlyMapped,
          capturedSource: 'network-status'
        });
      }

      const values = Object.values(node);
      for (let i = 0; i < values.length; i += 1) {
        if (values[i] && typeof values[i] === 'object') {
          queue.push({ node: values[i], depth: depth + 1 });
        }
      }
    }

    return found;
  }

  function parseDomItemsFromLines(lines) {
    const items = [];
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      // Zomato summary lines often join items with commas: "1 x Rice Bath, 1 x Masala Dosa"
      const parts = /\d+\s*[x×]\s+/.test(line) ? line.split(/\s*,\s*(?=\d+\s*[x×]\s+)/) : [line];
      let addedFromThisLine = 0;
      parts.forEach((segment) => {
        const clean = segment.trim();
        if (!clean) return;
        const m = clean.match(/^(\d+)\s*[x×]\s+(.+?)(?:\s+(?:₹|Rs\.?)\s*(\d+(?:\.\d+)?))?$/i)
          || clean.match(/^(.+?)\s+[x×]\s*(\d+)(?:\s+(?:₹|Rs\.?)\s*(\d+(?:\.\d+)?))?$/i);
        if (m) {
          const isQtyFirst = /^\d+$/.test(m[1]);
          const qty = Math.max(1, parseInt(isQtyFirst ? m[1] : m[2], 10) || 1);
          const name = String(isQtyFirst ? m[2] : m[1]).trim();
          const linePrice = toNumber(m[3], 0);
          if (name && name.length < 100) {
            items.push({
              id: `dom-${items.length + 1}`,
              name,
              price: linePrice > 0 ? Math.round(linePrice / qty) : 0,
              quantity: qty
            });
            addedFromThisLine += 1;
          }
        }
      });

      // Zomato Partner renders "2 x", "Set Masala Dosa", "₹278" on consecutive block lines
      if (addedFromThisLine === 0 && i + 1 < lines.length) {
        const qtyOnlyMatch = line.match(/^(\d+)\s*[x×]$/i);
        if (qtyOnlyMatch) {
          const qty = Math.max(1, parseInt(qtyOnlyMatch[1], 10) || 1);
          const nextName = String(lines[i + 1] || '').trim();
          if (
            nextName &&
            nextName.length < 100 &&
            !/^(?:₹|Rs\.?)\s*\d/i.test(nextName) &&
            !/^(?:Total\s*Bill|PAID|Send\s*cutlery|View\s*all)/i.test(nextName)
          ) {
            items.push({
              id: `dom-${items.length + 1}`,
              name: nextName,
              price: 0,
              quantity: qty
            });
            addedFromThisLine = 1;
            i += 1;
          }
        }
      }

      // Zomato detail panel puts item price on the next line ("1 x Rice Bath" or "2 x\nSet Masala Dosa" followed by "₹278")
      if (addedFromThisLine === 1 && items.length > 0 && items[items.length - 1].price === 0 && i + 1 < lines.length) {
        const nextPriceMatch = lines[i + 1].match(/^(?:₹|Rs\.?)\s*(\d+(?:\.\d+)?)$/);
        if (nextPriceMatch) {
          const lastItem = items[items.length - 1];
          const amt = toNumber(nextPriceMatch[1], 0);
          if (amt > 0) {
            lastItem.price = Math.round(amt / lastItem.quantity);
          }
          i += 1;
        }
      }
    }
    return items;
  }

  function extractOrdersFromDom(platform) {
    if (/orderHistory/i.test(window.location?.pathname || '')) {
      return [];
    }
    const orders = [];
    const seenIdsInDom = new Set();
    const tabStatusHint = detectActiveTabStatusHint();
    const selectors = [
      '[data-testid*="order"]',
      '[class*="order-card"]',
      '[class*="OrderCard"]',
      '[class*="orderCard"]',
      'div, section, article, li'
    ];
    const candidates = document.querySelectorAll(selectors.join(','));
    candidates.forEach((el) => {
      const text = (el.innerText || '').trim();
      if (!text || text.length < 20 || text.length > 2200) return;
      if (IGNORED_STATUS_RE.test(text)) return;

      // Support both 4-digit Zomato tab IDs ("ID:\n0170") and longer 5-14 digit order IDs
      const idMatch = text.match(/\b(?:Order\s*)?(?:ID\s*[:#]|#)\s*(\d{4,14})/i);
      if (!idMatch) return;
      const platformOrderId = idMatch[1];
      if (seenIdsInDom.has(platformOrderId)) return;

      // Ensure we picked an individual card rather than a wrapper containing multiple orders
      const distinctIds = new Set(Array.from(text.matchAll(/\b(?:Order\s*)?(?:ID\s*[:#]|#)\s*(\d{4,14})/gi)).map(m => m[1]));
      if (distinctIds.size > 1) return;

      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      const items = parseDomItemsFromLines(lines);
      if (items.length === 0) return;

      let customerName = '';
      const byMatch = text.match(/(?:Name\s*:\s*|\bBy\s+)([A-Za-z][A-Za-z\s.]{1,40})/m);
      if (byMatch) {
        customerName = byMatch[1].trim();
      } else {
        for (let i = 1; i < lines.length; i += 1) {
          if (/^(?:\d+(?:st|nd|rd|th)\s+order|Placed\s*:)/i.test(lines[i])) {
            for (let k = i - 1; k >= Math.max(0, i - 3); k -= 1) {
              const cand = lines[k].replace(/[▸▶►>]+$/g, '').trim();
              if (
                cand &&
                cand.length >= 2 &&
                cand.length <= 42 &&
                /[A-Za-z]{2,}/.test(cand) &&
                !/^\s*\|/.test(cand) &&
                !/\b(?:am|pm|mins?|kms?|away)\b/i.test(cand) &&
                !/^(?:KOT|ORDER|ZOMATO|SWIGGY|PAID|Call|ID\s*:?|Timeline|PRIORITY\s*ORDER|ZOMATO\s*-\s*DELIVERY|Send\s*cutlery)$/i.test(cand)
              ) {
                customerName = cand;
                break;
              }
            }
            if (customerName) break;
          }
        }
      }

      const fallbackSum = items.reduce((s, it) => s + it.price * it.quantity, 0);
      const totalMatch = text.match(/(?:Total(?:\s+Bill)?|Payable|Grand\s*Total|Net\s*Amount)[\s\S]{0,24}?(?:₹|Rs\.?)\s*(\d+(?:,\d+)*(?:\.\d+)?)/i);
      let totalAmount = totalMatch ? Math.round(toNumber(totalMatch[1], fallbackSum)) : 0;
      if (totalAmount <= 0) {
        const standaloneMatches = Array.from(text.matchAll(/^\s*(?:₹|Rs\.?)\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*$/gim));
        const standaloneLast = standaloneMatches.length > 0
          ? Math.round(toNumber(standaloneMatches[standaloneMatches.length - 1][1], 0))
          : 0;
        totalAmount = fallbackSum > 0 ? fallbackSum : standaloneLast;
      }

      let domStatus = tabStatusHint || '';
      if (/\b(cancelled|canceled|order rejected)\b/i.test(text)) {
        domStatus = 'cancelled';
      } else if (/\b(picked\s*up\s*(?:by|at)|order\s*delivered|delivered\s*at|mark\s*delivered)\b/i.test(text)) {
        domStatus = 'completed';
      } else if (/\b(ready\s*for\s*pickup|food\s*(?:is\s*)?ready|mark\s*picked\s*up|waiting\s*for\s*rider\s*pickup)\b/i.test(text)) {
        domStatus = 'ready';
      } else if (/\border\s*ready\b/i.test(text)) {
        // Zomato's Preparing card shows the blue "Order ready (MM:SS)" button
        domStatus = 'preparing';
      } else if (/\b(accept\s*order|reject|new\s*order)\b/i.test(text)) {
        domStatus = 'new';
      }

      seenIdsInDom.add(platformOrderId);
      orders.push({
        platform,
        platformOrderId,
        customerName,
        items,
        subtotalAmount: fallbackSum > 0 ? fallbackSum : totalAmount,
        packagingCharge: 0,
        totalAmount,
        notes: '',
        platformStatus: domStatus || 'new',
        capturedSource: 'dom-card'
      });
    });
    return orders;
  }

  function dispatchCapturedOrders(orders) {
    if (!Array.isArray(orders) || orders.length === 0) return;
    const fresh = orders.filter((ord) => {
      const key = `${ord.platform}:${ord.platformOrderId}`;
      if (!ord.platformOrderId) return false;
      const nextStatus = ord.platformStatus || 'new';
      if (localSeenStatuses.get(key) === nextStatus) return false;
      localSeenStatuses.set(key, nextStatus);
      return true;
    });
    if (fresh.length === 0) return;

    try {
      chrome.runtime.sendMessage({
        type: 'CAPTURE_ORDERS',
        orders: fresh
      }, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // Ignore if extension context invalidated after reload
    }
  }

  function extractMenuCatalogFromJson(root, targetMap = capturedMenuCatalog) {
    const queue = [{ node: root, depth: 0 }];
    const visited = new Set();
    let added = 0;

    while (queue.length > 0 && added < 1000) {
      const { node, depth } = queue.shift();
      if (!node || typeof node !== 'object' || depth > 8) continue;
      if (visited.has(node)) continue;
      visited.add(node);

      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i += 1) {
          queue.push({ node: node[i], depth: depth + 1 });
        }
        continue;
      }

      // Skip order objects so order extraction & menu catalog extraction don't collide
      if (isLikelyOrderObject(node)) continue;

      const rawName = String(
        node.dish_name || node.dishName || node.item_name || node.itemName || node.product_name || node.name || ''
      ).trim();
      const rawPrice = toNumber(
        node.zomato_price ?? node.zomatoPrice ?? node.display_price ?? node.displayPrice ?? node.base_price ?? node.basePrice ?? node.default_price ?? node.defaultPrice ?? node.price,
        0
      );
      if (
        rawName &&
        rawName.length >= 2 &&
        rawName.length <= 90 &&
        rawPrice > 0 &&
        rawPrice < 10000 &&
        !node.restaurant_id &&
        !node.category_id &&
        !node.categories
      ) {
        const key = rawName.toLowerCase();
        if (!targetMap.has(key)) {
          targetMap.set(key, { name: rawName, price: Math.round(rawPrice) });
          added += 1;
        }
      }

      const values = Object.values(node);
      for (let i = 0; i < values.length; i += 1) {
        if (values[i] && typeof values[i] === 'object') {
          queue.push({ node: values[i], depth: depth + 1 });
        }
      }
    }
    return added;
  }

  function extractMenuCatalogFromDom() {
    const map = new Map();
    if (/orderHistory/i.test(window.location?.pathname || '')) {
      return [];
    }
    const candidates = document.querySelectorAll('div, li, tr, section, article');
    candidates.forEach((el) => {
      const text = (el.innerText || '').trim();
      if (!text || text.length < 4 || text.length > 260) return;
      if (/(?:ID\s*:|Total\s*Bill|Subtotal|Taxes|In\s*Stock|Out\s*of\s*Stock)/i.test(text) && text.length > 180) return;

      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      if (lines.length < 2 || lines.length > 8) return;

      // Look for a dish name line (not purely numeric/price/status) paired with a price line
      let dishName = '';
      let dishPrice = 0;
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const sameLine = line.match(/^([A-Za-z][A-Za-z0-9\s()\/&+\-,.]{1,75}?)\s*(?:₹|Rs\.?)\s*(\d+(?:\.\d+)?)(?:\s*\|\s*.*)?$/);
        if (sameLine) {
          dishName = sameLine[1].trim();
          dishPrice = Math.round(toNumber(sameLine[2], 0));
          break;
        }
        const priceOnly = line.match(/^(?:₹|Rs\.?)\s*(\d+(?:\.\d+)?)(?:\s*\|\s*.*)?$/);
        if (priceOnly && !dishPrice) {
          dishPrice = Math.round(toNumber(priceOnly[1], 0));
          continue;
        }
        if (
          !dishName &&
          /[A-Za-z]{2,}/.test(line) &&
          !/^(?:veg|non-veg|egg|recommended|bestseller|add|edit|in stock|out of stock|menu|orders|all items|customisable|timings applied)$/i.test(line) &&
          !/^\d+\s*(?:items?|media rejected.*)$/i.test(line)
        ) {
          dishName = line;
        }
      }

      if (dishName && dishPrice > 0 && dishPrice < 10000) {
        const key = dishName.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { name: dishName, price: dishPrice });
        }
      }
    });
    return Array.from(map.values());
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'mfc-delivery-page-hook') {
      return;
    }
    const platform = event.data.platform || detectPlatform();
    if (!platform) return;
    const extracted = extractOrdersFromJson(event.data.payload, platform);
    dispatchCapturedOrders(extracted);
    extractMenuCatalogFromJson(event.data.payload);
  });

  function scheduleDomScan(force = false) {
    const platform = detectPlatform();
    if (!platform) return [];
    const now = Date.now();
    if (!force && now - lastDomScanAt < 2500) return [];
    lastDomScanAt = now;
    const found = extractOrdersFromDom(platform);
    dispatchCapturedOrders(found);
    return found;
  }

  const observer = new MutationObserver(() => {
    scheduleDomScan(false);
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => scheduleDomScan(true), 2000);
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.type === 'SCAN_ACTIVE_TAB') {
      const platform = detectPlatform();
      const found = extractOrdersFromDom(platform);
      dispatchCapturedOrders(found);
      sendResponse({
        ok: true,
        platform,
        detectedCount: found.length,
        orders: found
      });
      return true;
    }
    if (msg.type === 'SCAN_ZOMATO_MENU') {
      const platform = detectPlatform();
      const merged = new Map(capturedMenuCatalog);
      extractMenuCatalogFromDom().forEach((entry) => {
        const key = entry.name.toLowerCase();
        if (!merged.has(key)) merged.set(key, entry);
      });
      const menuItems = Array.from(merged.values());
      sendResponse({
        ok: true,
        platform,
        menuItems
      });
      return true;
    }
    return false;
  });
})();
