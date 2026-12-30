/**
 * Thermal Printer Service for The Court Of Cravings
 * Supports 58mm (2-inch, 32-col) Seznik Veer & 80mm (3-inch, 48-col) Helett H80I Auto-Cut thermal printers.
 */

const PAPER_WIDTH_STORAGE_PREFIX = 'coc_printer_paper_width_v1_';
const DELIVERY_PAPER_WIDTH_PREFIX = 'coc_delivery_paper_width_v1_';
const WIN_PRINTER_STORAGE_PREFIX = 'coc_win_usb_printer_v1_';
const WIN_DELIVERY_PRINTER_PREFIX = 'coc_win_delivery_printer_v1_';
const WIN_EPSON_LAN_IP_PREFIX = 'coc_win_epson_lan_ip_v1_';
const WIN_DELIVERY_LAN_IP_PREFIX = 'coc_win_delivery_lan_ip_v1_';
const WIN_EPSON_RASTER_MODE_PREFIX = 'coc_win_epson_raster_v1_';
const WIN_DELIVERY_RASTER_MODE_PREFIX = 'coc_win_delivery_raster_v1_';

export function normalizeLanIpInput(rawIp) {
  const stripped = String(rawIp || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split(':')[0]
    .trim();
  if (!stripped) return '';
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(stripped)) return '';
  if (stripped === '127.0.0.1' || stripped === '0.0.0.0') return '';
  return stripped;
}

export function getSavedEpsonLanIp(outletId, scope = 'counter', fallbackToCounter = true) {
  if (typeof window === 'undefined') return '';
  try {
    const key = getScopedStorageKey(WIN_EPSON_LAN_IP_PREFIX, WIN_DELIVERY_LAN_IP_PREFIX, outletId, scope);
    const raw = localStorage.getItem(key) || '';
    const clean = normalizeLanIpInput(raw);
    if (clean || scope !== 'delivery' || !fallbackToCounter) return clean;
    const counterKey = getScopedStorageKey(WIN_EPSON_LAN_IP_PREFIX, WIN_DELIVERY_LAN_IP_PREFIX, outletId, 'counter');
    return normalizeLanIpInput(localStorage.getItem(counterKey) || '');
  } catch {
    return '';
  }
}

export function setSavedEpsonLanIp(outletId, ip, scope = 'counter') {
  if (typeof window === 'undefined') return '';
  const clean = normalizeLanIpInput(ip);
  try {
    const key = getScopedStorageKey(WIN_EPSON_LAN_IP_PREFIX, WIN_DELIVERY_LAN_IP_PREFIX, outletId, scope);
    if (clean) {
      localStorage.setItem(key, clean);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage error
  }
  return clean;
}

export function getLanRasterMode(outletId, scope = 'counter') {
  if (typeof window === 'undefined') return 'gs-l';
  try {
    const key = getScopedStorageKey(WIN_EPSON_RASTER_MODE_PREFIX, WIN_DELIVERY_RASTER_MODE_PREFIX, outletId, scope);
    const raw = localStorage.getItem(key);
    if (raw === 'gs-v-0' || raw === 'gs-l') return raw;
    if (scope === 'delivery') {
      const counterRaw = localStorage.getItem(
        getScopedStorageKey(WIN_EPSON_RASTER_MODE_PREFIX, WIN_DELIVERY_RASTER_MODE_PREFIX, outletId, 'counter')
      );
      if (counterRaw === 'gs-v-0' || counterRaw === 'gs-l') return counterRaw;
    }
    return 'gs-l';
  } catch {
    return 'gs-l';
  }
}

export function setLanRasterMode(outletId, mode, scope = 'counter') {
  const normalized = mode === 'gs-v-0' ? 'gs-v-0' : 'gs-l';
  if (typeof window !== 'undefined') {
    try {
      const key = getScopedStorageKey(WIN_EPSON_RASTER_MODE_PREFIX, WIN_DELIVERY_RASTER_MODE_PREFIX, outletId, scope);
      localStorage.setItem(key, normalized);
    } catch {
      // Ignore storage error
    }
  }
  return normalized;
}

export function isWindowsDesktopApp() {
  return typeof window !== 'undefined' && Boolean(
    window.MyfoodcartWindowsPrinter &&
    typeof window.MyfoodcartWindowsPrinter.printReceiptHtml === 'function'
  );
}

export function getOrderPrinterScope(order) {
  const source = String(order?.orderSource || order?.platform || '').trim().toLowerCase();
  if (source === 'swiggy' || source === 'zomato' || order?.orderType === 'delivery') {
    return 'delivery';
  }
  return 'counter';
}

export function shouldPrintDualDeliverySlips(order, restaurant) {
  const outletId = String(restaurant?.id || order?.restaurantId || '').trim().toLowerCase();
  if (outletId !== 'mysuru-express') return false;
  const source = String(order?.orderSource || order?.platform || '').trim().toLowerCase();
  return source === 'swiggy' || source === 'zomato' || order?.orderType === 'delivery';
}

function getScopedStorageKey(basePrefix, deliveryPrefix, outletId, scope = 'counter') {
  const prefix = scope === 'delivery' ? deliveryPrefix : basePrefix;
  return `${prefix}${outletId || 'default'}`;
}

export function getPrinterPaperWidth(outletId, scope = 'counter') {
  const hasScopedLan = Boolean(getSavedEpsonLanIp(outletId, scope));
  const defaultWidth = isWindowsDesktopApp() || hasScopedLan || isPersistentUsbConnected(scope) ? '80mm' : '58mm';
  if (typeof window === 'undefined') return defaultWidth;
  try {
    const raw = localStorage.getItem(
      getScopedStorageKey(PAPER_WIDTH_STORAGE_PREFIX, DELIVERY_PAPER_WIDTH_PREFIX, outletId, scope)
    );
    if (raw === '80mm' || raw === '58mm') return raw;
    if (scope === 'delivery') {
      const counterRaw = localStorage.getItem(
        getScopedStorageKey(PAPER_WIDTH_STORAGE_PREFIX, DELIVERY_PAPER_WIDTH_PREFIX, outletId, 'counter')
      );
      if (counterRaw === '80mm' || counterRaw === '58mm') return counterRaw;
    }
  } catch {
    // ignore storage read errors
  }
  return defaultWidth;
}

export function setPrinterPaperWidth(outletId, width, scope = 'counter') {
  const normalized = width === '80mm' ? '80mm' : '58mm';
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(
        getScopedStorageKey(PAPER_WIDTH_STORAGE_PREFIX, DELIVERY_PAPER_WIDTH_PREFIX, outletId, scope),
        normalized
      );
    } catch {
      // ignore storage write errors
    }
  }
  return normalized;
}

export function getSavedWindowsPrinter(outletId, scope = 'counter', fallbackToCounter = true) {
  if (typeof window === 'undefined') return '';
  try {
    const own = localStorage.getItem(
      getScopedStorageKey(WIN_PRINTER_STORAGE_PREFIX, WIN_DELIVERY_PRINTER_PREFIX, outletId, scope)
    ) || '';
    if (own || scope !== 'delivery' || !fallbackToCounter) return own;
    return localStorage.getItem(
      getScopedStorageKey(WIN_PRINTER_STORAGE_PREFIX, WIN_DELIVERY_PRINTER_PREFIX, outletId, 'counter')
    ) || '';
  } catch {
    return '';
  }
}

export function setSavedWindowsPrinter(outletId, printerName, scope = 'counter') {
  if (typeof window === 'undefined') return;
  try {
    const key = getScopedStorageKey(WIN_PRINTER_STORAGE_PREFIX, WIN_DELIVERY_PRINTER_PREFIX, outletId, scope);
    if (printerName) {
      localStorage.setItem(key, String(printerName));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage write errors
  }
}

export async function listWindowsThermalPrinters() {
  if (!isWindowsDesktopApp() || typeof window.MyfoodcartWindowsPrinter.listPrinters !== 'function') {
    return [];
  }
  return window.MyfoodcartWindowsPrinter.listPrinters();
}

// Common GATT service UUIDs used by 58mm/80mm Bluetooth thermal printers
const PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', // Standard ESC/POS printer service (char 2af1)
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // POS-58 common BLE service (char bef8d6c9)
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC transparent UART (char 49535343-8841)
  '0000ae30-0000-1000-8000-00805f9b34fb', // AE30 thermal printer service (char ae01)
  '0000ff00-0000-1000-8000-00805f9b34fb', // Generic custom vendor BLE serial (char ff02)
  '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 / CC254x BLE UART (char ffe1)
  '0000ae00-0000-1000-8000-00805f9b34fb', // Rongta / MPT BLE
  '0000fee7-0000-1000-8000-00805f9b34fb', // Standard mini-printer service
  '0000af30-0000-1000-8000-00805f9b34fb'
];

// Standard non-printer GATT services that must never be picked by fallback scan
const SKIP_GATT_SERVICES = new Set([
  '00001800-0000-1000-8000-00805f9b34fb', // Generic Access
  '00001801-0000-1000-8000-00805f9b34fb', // Generic Attribute
  '0000180a-0000-1000-8000-00805f9b34fb', // Device Information
  '0000180f-0000-1000-8000-00805f9b34fb', // Battery Service
  '00001812-0000-1000-8000-00805f9b34fb'  // HID
]);

// Known thermal-printer TX/RX data characteristic UUIDs (ordered by specificity; skips control characteristics like ISSC 4c8a)
const PREFERRED_PRINT_CHARS = [
  '00002af1-0000-1000-8000-00805f9b34fb',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
  'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  '0000ae01-0000-1000-8000-00805f9b34fb',
  '0000ff02-0000-1000-8000-00805f9b34fb',
  '0000ffe1-0000-1000-8000-00805f9b34fb'
];

/**
 * Format a 32-character line with left and right aligned text
 */
function formatTwoColumns(left, right, width = 32) {
  const leftStr = String(left || '');
  const rightStr = String(right || '');
  const spaceCount = width - leftStr.length - rightStr.length;
  if (spaceCount <= 0) {
    return `${leftStr.slice(0, width - rightStr.length - 1)} ${rightStr}`;
  }
  return leftStr + ' '.repeat(spaceCount) + rightStr;
}

/**
 * Format fixed-column currency string so "Rs." always starts in a straight column
 * e.g. formatFixedPrice('Rs.', 60, 7) -> "Rs.  60", formatFixedPrice('Rs.', 1631, 7) -> "Rs.1631"
 */
function formatFixedPrice(currency, amount, width = 7) {
  const cur = String(currency || '');
  const numStr = String(amount ?? 0);
  const numWidth = Math.max(numStr.length, width - cur.length);
  return `${cur}${numStr.padStart(numWidth)}`;
}

/**
 * Format 3-column 32-char Font A row with straight Qty and straight "Rs." Total
 * Example: "Tea                   x3 Rs.  60"
 */
function formatItemRow(name, qty, total, width = 32, currency = '₹', priceWidth = 7, qtyWidth = 3) {
  const priceCol = formatFixedPrice(currency, total, priceWidth);
  const qtyCol = `x${qty}`.padStart(qtyWidth);
  const nameWidth = width - 1 - qtyCol.length - 1 - priceCol.length;

  const cleanName = String(name || '').trim();
  if (cleanName.length <= nameWidth) {
    return `${cleanName.padEnd(nameWidth)} ${qtyCol} ${priceCol}`;
  }

  // Word-wrap longer dish names onto line 2 without breaking Qty or Rs. alignment
  let splitIdx = cleanName.lastIndexOf(' ', nameWidth);
  if (splitIdx <= 0) splitIdx = nameWidth;
  const firstLineName = cleanName.slice(0, splitIdx).trim();
  const restName = cleanName.slice(splitIdx).trim();

  return `${firstLineName.padEnd(nameWidth)} ${qtyCol} ${priceCol}\r\n  ${restName}`;
}

function concatUint8Arrays(parts) {
  const totalLength = parts.reduce((acc, curr) => acc + curr.length, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    combined.set(part, offset);
    offset += part.length;
  }
  return combined;
}

/**
 * Format receipt date and time into clean ASCII strings (e.g. "26 Nov 2026", "02:52 am")
 */
function formatReceiptDateTime(createdAt) {
  const d = createdAt ? new Date(createdAt) : new Date();
  const dateOnly = d
    .toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    .replace(/[\u00a0\u202f\s]+/g, ' ')
    .trim();
  const timeOnly = d
    .toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    .replace(/[\u00a0\u202f\s]+/g, ' ')
    .trim();
  return { dateOnly, timeOnly };
}

function wrapThermalText(text, maxWidth = 32) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxWidth) return [clean];

  const words = clean.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current.replace(/,\s*$/, ''));
      current = word.length > maxWidth ? word.slice(0, maxWidth) : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function centerThermalText(text, width = 32) {
  const str = String(text || '').trim();
  if (str.length >= width) return str;
  const leftPad = Math.floor((width - str.length) / 2);
  return ' '.repeat(leftPad) + str;
}

function getThermalHeaderMeta(restaurant, lineWidth = 32) {
  const rawName = String(restaurant?.name || 'THE COURT OF CRAVINGS').trim();
  const displayName = rawName.replace(/[^\x20-\x7E]/g, '').trim().toUpperCase() || 'RESTAURANT';
  const titleLines = wrapThermalText(displayName, lineWidth);

  const branchName = String(restaurant?.branchName || '').replace(/[^\x20-\x7E]/g, '').trim();
  const address = String(restaurant?.address || '').replace(/[^\x20-\x7E]/g, '').trim();
  const gstin = String(restaurant?.gstin || '').replace(/[^\x20-\x7E]/g, '').trim();
  const rawTagline = String(restaurant?.tagline || '100% Pure Vegetarian')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();

  const detailEntries = [];
  if (rawTagline) {
    wrapThermalText(rawTagline, lineWidth).forEach(text => detailEntries.push({ text, compact: false }));
  }
  if (branchName && (!address || !address.toLowerCase().includes(branchName.toLowerCase()))) {
    wrapThermalText(branchName, lineWidth).forEach(text => detailEntries.push({ text, compact: false }));
  }
  if (address) {
    wrapThermalText(address, lineWidth).forEach(text => detailEntries.push({ text, compact: false }));
  }
  if (gstin) {
    wrapThermalText(`GSTIN: ${gstin}`, lineWidth).forEach(text => detailEntries.push({ text, compact: false }));
  }

  return {
    displayName,
    titleLines,
    detailEntries
  };
}

export function getOrderSourceReceiptMeta(order) {
  const source = String(order?.orderSource || order?.platform || '').trim().toLowerCase();
  const isSwiggy = source === 'swiggy';
  const isZomato = source === 'zomato';
  const isDelivery = isSwiggy || isZomato || order?.orderType === 'delivery';

  if (isSwiggy || isZomato) {
    const label = isSwiggy ? 'SWIGGY ORDER' : 'ZOMATO ORDER';
    const platformId = String(order?.platformOrderId || '').trim().replace(/^#/, '');
    return {
      isDelivery: true,
      platform: isSwiggy ? 'swiggy' : 'zomato',
      bannerLabel: label,
      rightOrderTag: label,
      modalBillingType: label,
      paymentLabel: isSwiggy ? 'AGGREGATOR (SWIGGY)' : 'AGGREGATOR (ZOMATO)',
      platformIdLabel: platformId ? `${isSwiggy ? 'Swiggy ID' : 'Zomato ID'}: #${platformId}` : ''
    };
  }

  return {
    isDelivery,
    platform: null,
    bannerLabel: '',
    rightOrderTag: order?.orderType === 'hd'
      ? 'COC HD'
      : order?.orderSource === 'cafe-pos'
      ? 'Counter POS'
      : `Table ${order?.tableNo || 'N/A'}`,
    modalBillingType: order?.orderType === 'hd'
      ? 'COC HD • HOTEL ORDER'
      : order?.orderSource === 'cafe-pos'
      ? 'CAFE COUNTER BILL'
      : 'TABLE / QR ORDER',
    paymentLabel: order?.paymentMethod === 'upi'
      ? 'ONLINE (UPI)'
      : order?.paymentMethod === 'cash'
      ? 'CASH'
      : '',
    platformIdLabel: ''
  };
}

/**
 * Generate human-readable plain text receipt (for RawBT intent or preview)
 */
export function getReceiptTotalsSummary(order) {
  const itemsTotal = (order?.items || []).reduce(
    (sum, it) => sum + ((Number(it.price) || 0) * (Number(it.quantity) || 1)),
    0
  );
  const discountAmount = Math.max(0, Number(order?.discountAmount) || 0);
  const finalTotal = Math.max(0, Number(order?.totalAmount) || 0);
  const rawSubtotal = Number(order?.subtotalAmount);
  const subtotal = Number.isFinite(rawSubtotal) && rawSubtotal > 0
    ? rawSubtotal
    : discountAmount > 0
    ? finalTotal + discountAmount
    : itemsTotal || finalTotal;
  const discountLabel =
    order?.discountType === 'percent' && Number(order?.discountValue) > 0
      ? `Discount (${Number(order.discountValue)}%):`
      : 'Discount:';
  return { subtotal, discountAmount, discountLabel, finalTotal };
}

function formatCompactKotDateTime(createdAt) {
  const d = createdAt ? new Date(createdAt) : new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${min}`;
}

function getTotalItemsQty(order) {
  return (order?.items || []).reduce((sum, it) => sum + (Number(it?.quantity) || 1), 0);
}

function getDeliveryKotChannelMeta(order) {
  const sourceMeta = getOrderSourceReceiptMeta(order);
  const cleanOrderId = String(order?.id || '01').replace(/^#/, '').trim();
  const cleanPlatformId = String(order?.platformOrderId || '').replace(/^#/, '').trim();
  const platformTag =
    sourceMeta.platform === 'swiggy'
      ? 'SWIGGY'
      : sourceMeta.platform === 'zomato'
      ? 'ZOMATO'
      : 'DELIVERY';
  return {
    kotNumberLabel: `KOT - ${cleanOrderId || '01'}`,
    channelLabel: cleanPlatformId ? `${platformTag} #${cleanPlatformId}` : platformTag,
    platformTag,
    cleanPlatformId
  };
}

function toAsciiClean(str) {
  return String(str || '').replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim();
}

function getCleanReceiptCustomerName(rawName) {
  const cleaned = toAsciiClean(rawName).replace(/^[\s|•:-]+/, '').trim();
  if (!cleaned) return '';
  if (/^(?:\d{1,2}:\d{2}\s*(?:am|pm)?|\d+\s*(?:mins?|hrs?|kms?)(?:\s+ago)?)$/i.test(cleaned)) {
    return '';
  }
  return cleaned;
}

function parseMysuruPlateRotiItem(item, restaurant = null) {
  const rawName = String(item?.name || '').trim();
  const qty = Math.max(1, Number(item?.quantity) || 1);
  if (!rawName) {
    return { rawName: 'Item', isPlateRoti: false, canonicalDish: '', suffix: '', qty };
  }

  const rid = String(restaurant?.id || '').trim();
  if (rid && rid !== 'mysuru-express') {
    return { rawName, isPlateRoti: false, canonicalDish: '', suffix: '', qty };
  }

  const plateMatch =
    rawName.match(/^\s*2\s+(akki\s*roti|ragi\s*roti|chapati)\b(.*)$/i) ||
    rawName.match(/^\s*(akki\s*roti|ragi\s*roti|chapati)\s*\(\s*2\s*(?:pcs?|pieces?)\s*\)(.*)$/i);
  if (!plateMatch) {
    return { rawName, isPlateRoti: false, canonicalDish: '', suffix: '', qty };
  }

  const baseRaw = plateMatch[1].toLowerCase().replace(/\s+/g, ' ').trim();
  const canonicalDish =
    baseRaw.includes('akki')
      ? 'Akki Roti'
      : baseRaw.includes('ragi')
      ? 'Ragi Roti'
      : 'Chapati';
  const suffix = String(plateMatch[2] || '').trim();
  return { rawName, isPlateRoti: true, canonicalDish, suffix, qty };
}

export function formatReceiptItemDisplayName(item, { isKot = false, restaurant = null } = {}) {
  const parsed = parseMysuruPlateRotiItem(item, restaurant);
  if (!parsed.isPlateRoti) {
    return parsed.rawName;
  }
  if (isKot) {
    return `${parsed.qty} Plate ${parsed.canonicalDish}${parsed.suffix ? ` ${parsed.suffix}` : ''}`;
  }
  return `Plate ${parsed.canonicalDish} (2 pcs)${parsed.suffix ? ` ${parsed.suffix}` : ''}`;
}

export function getKotItemQuantity(item, restaurant = null) {
  const parsed = parseMysuruPlateRotiItem(item, restaurant);
  return parsed.isPlateRoti ? parsed.qty * 2 : parsed.qty;
}

export function generatePlainTextReceipt(order, restaurant) {
  const { titleLines, detailEntries } = getThermalHeaderMeta(restaurant);
  const { dateOnly, timeOnly } = formatReceiptDateTime(order.createdAt);
  const { subtotal, discountAmount, discountLabel, finalTotal } = getReceiptTotalsSummary(order);
  const dualDelivery = shouldPrintDualDeliverySlips(order, restaurant);
  const cleanCustomerName = getCleanReceiptCustomerName(order?.customerName);
  const totalQty = getTotalItemsQty(order);

  const sourceMeta = getOrderSourceReceiptMeta(order);
  const lines = [
    '================================',
    ...titleLines.map(line => centerThermalText(line, 32)),
    ...detailEntries.map(({ text, compact }) =>
      compact && text.length > 32 ? text : centerThermalText(text, 32)
    ),
    '================================',
    ...(sourceMeta.bannerLabel
      ? [centerThermalText(`*** ${sourceMeta.bannerLabel} ***`, 32), '--------------------------------']
      : []),
    ...(dualDelivery && cleanCustomerName ? [`Name: ${cleanCustomerName}`] : []),
    formatTwoColumns(`Token: ${order.id}`, dualDelivery ? (sourceMeta.platformIdLabel ? sourceMeta.platformIdLabel.replace(/^[^:]+:\s*/, '') : '') : sourceMeta.rightOrderTag),
    ...(!dualDelivery && sourceMeta.platformIdLabel ? [sourceMeta.platformIdLabel] : []),
    formatTwoColumns(`Date: ${dateOnly}`, timeOnly),
    ...(sourceMeta.isDelivery ? [formatTwoColumns('Payment Mode:', dualDelivery ? 'PREPAID ONLINE' : sourceMeta.paymentLabel)] : []),
    '--------------------------------',
    `${'Item'.padEnd(20)} ${'Qty'.padStart(3)} ${'Total'.padStart(7)}`,
    '--------------------------------',
  ];

  (order.items || []).forEach(it => {
    const itemTotal = (it.price || 0) * (it.quantity || 1);
    const billItemName = formatReceiptItemDisplayName(it, { isKot: false, restaurant });
    lines.push(formatItemRow(billItemName, it.quantity || 1, itemTotal, 32, '₹'));
  });

  lines.push('--------------------------------');
  if (dualDelivery) {
    lines.push(formatTwoColumns(`Total Qty: ${totalQty}`, `Sub Total: ₹${subtotal}`));
  } else {
    lines.push(formatTwoColumns('Subtotal:', `₹${subtotal}`));
  }
  if (discountAmount > 0) {
    lines.push(formatTwoColumns(discountLabel, `-₹${discountAmount}`));
  }
  lines.push('--------------------------------');
  lines.push(formatTwoColumns(dualDelivery ? 'Grand Total:' : 'GRAND TOTAL:', `₹${finalTotal}`));
  lines.push('================================');

  if (order.notes) {
    lines.push(`Kitchen Note: ${order.notes}`);
    lines.push('--------------------------------');
  }

  lines.push('   Thank You For Dining With Us!  ');
  lines.push('       Please Visit Again!        ');

  if (dualDelivery) {
    const { kotNumberLabel, channelLabel } = getDeliveryKotChannelMeta(order);
    lines.push('\n--------------------------------');
    lines.push(centerThermalText('CUT / TEAR HERE', 32));
    lines.push('--------------------------------');
    lines.push(centerThermalText(formatCompactKotDateTime(order.createdAt), 32));
    lines.push(centerThermalText(kotNumberLabel, 32));
    lines.push(centerThermalText(channelLabel, 32));
    lines.push('.'.repeat(32));
    lines.push(`${'Item'.padEnd(18)} ${'Note'.padEnd(8)} ${'Qty.'.padStart(4)}`);
    (order.items || []).forEach((it) => {
      const qty = getKotItemQuantity(it, restaurant);
      const itemNote = String(it?.specialNote || it?.note || it?.notes || it?.instructions || '').trim() || '--';
      const kotItemName = formatReceiptItemDisplayName(it, { isKot: true, restaurant });
      const itemTitle = kotItemName.slice(0, 18);
      const shortNote = itemNote.slice(0, 8);
      lines.push(`${itemTitle.padEnd(18)} ${shortNote.padEnd(8)} ${String(qty).padStart(4)}`);
    });
    if (order.notes) {
      lines.push(`Special Note: ${order.notes}`);
    }
  }

  lines.push('\n\n\n'); // Feed lines

  return lines.join('\n');
}

const transparentLogoCache = new Map();
const headerRasterCache = new Map();

function loadLogoImage(logoUrl) {
  const src = String(logoUrl || '').trim();
  if (!src || typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    if (!src.startsWith('data:')) {
      image.crossOrigin = 'anonymous';
    }
    const timer = setTimeout(() => resolve(null), 900);
    image.onload = () => {
      clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    image.src = src;
  });
}

/**
 * Convert an outlet logo into a pure transparent black-ink canvas
 * (automatically removes solid dark circular/square backgrounds such as black seals
 * and leaves only crisp black foreground strokes on transparent background).
 */
async function buildTransparentLogoCanvas(logoUrl, targetSize = 88) {
  const src = String(logoUrl || '').trim();
  if (!src || typeof document === 'undefined') return null;

  const img = await loadLogoImage(src);
  if (!img) return null;

  try {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = targetSize;
    srcCanvas.height = targetSize;
    const sCtx = srcCanvas.getContext('2d');
    if (!sCtx) return null;

    const iw = img.naturalWidth || img.width || targetSize;
    const ih = img.naturalHeight || img.height || targetSize;
    const scale = Math.min(targetSize / iw, targetSize / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    sCtx.drawImage(img, (targetSize - dw) / 2, (targetSize - dh) / 2, dw, dh);

    const imgData = sCtx.getImageData(0, 0, targetSize, targetSize);
    const { data } = imgData;

    let darkPixels = 0;
    let brightPixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      if (alpha < 50) continue;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum < 85) darkPixels += 1;
      else if (lum >= 145) brightPixels += 1;
    }

    const isWhiteOnDark = darkPixels > brightPixels * 1.15;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = targetSize;
    outCanvas.height = targetSize;
    const oCtx = outCanvas.getContext('2d');
    if (!oCtx) return null;

    const outData = oCtx.createImageData(targetSize, targetSize);
    const dest = outData.data;

    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      if (alpha < 45) {
        dest[i + 3] = 0;
        continue;
      }
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (isWhiteOnDark) {
        // Keep bright logo lines as solid black ink; turn dark background completely transparent
        if (lum >= 95) {
          const boostAlpha = Math.min(255, Math.round(((lum - 75) / 140) * 255));
          dest[i] = 0;
          dest[i + 1] = 0;
          dest[i + 2] = 0;
          dest[i + 3] = Math.min(alpha, Math.max(boostAlpha, 160));
        } else {
          dest[i + 3] = 0;
        }
      } else {
        // Standard dark logo on light/white background: remove white pixels, keep dark strokes crisp
        if (lum < 175) {
          dest[i] = 0;
          dest[i + 1] = 0;
          dest[i + 2] = 0;
          dest[i + 3] = alpha;
        } else {
          dest[i + 3] = 0;
        }
      }
    }

    oCtx.putImageData(outData, 0, 0);
    return outCanvas;
  } catch {
    return null;
  }
}

/**
 * Generate a cached transparent black-ink PNG data URL for UI receipt/bill modals
 */
export async function getTransparentPrintLogoDataUrl(logoUrl) {
  const src = String(logoUrl || '').trim();
  if (!src) return '';
  if (transparentLogoCache.has(src)) {
    return transparentLogoCache.get(src);
  }
  const canvas = await buildTransparentLogoCanvas(src, 112);
  if (!canvas) return src;
  try {
    const outUrl = canvas.toDataURL('image/png');
    transparentLogoCache.set(src, outUrl);
    return outUrl;
  } catch {
    return src;
  }
}

function wrapCanvasTextLines(ctx, text, maxWidth) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function encodeCanvasToEscPosRaster(canvas, rasterFormat = 'gs-v-0') {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const width = canvas.width;
  const height = canvas.height;
  const widthBytes = Math.ceil(width / 8);
  const { data } = ctx.getImageData(0, 0, width, height);
  const rasterData = new Uint8Array(widthBytes * height);
  for (let y = 0; y < height; y++) {
    for (let xByte = 0; xByte < widthBytes; xByte++) {
      let byteVal = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xByte * 8 + bit;
        if (x >= width) continue;
        const idx = (y * width + x) * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum < 168) {
          byteVal |= (0x80 >> bit);
        }
      }
      rasterData[y * widthBytes + xByte] = byteVal;
    }
  }

  if (rasterFormat === 'gs-l') {
    // Official Epson TM-series GS ( L (fn=112 store raster + fn=50 print)
    const paramLen = 10 + rasterData.length;
    const storeHeader = new Uint8Array([
      0x1d, 0x28, 0x4c,
      paramLen & 0xff, (paramLen >> 8) & 0xff,
      0x30, 0x70, 0x30, 0x01, 0x01, 0x31,
      width & 0xff, (width >> 8) & 0xff,
      height & 0xff, (height >> 8) & 0xff
    ]);
    const printCmd = new Uint8Array([0x1d, 0x28, 0x4c, 0x02, 0x00, 0x30, 0x32]);
    return concatUint8Arrays([storeHeader, rasterData, printCmd]);
  }

  const header = new Uint8Array([
    0x1d, 0x76, 0x30, 0x00,
    widthBytes & 0xff, (widthBytes >> 8) & 0xff,
    height & 0xff, (height >> 8) & 0xff
  ]);
  return concatUint8Arrays([header, rasterData]);
}

/**
 * Render full 58mm (384-dot) or 80mm (576-dot) receipt header onto canvas as ESC/POS raster bytes:
 * Uses custom pre-designed outlet printer header banner when configured (e.g. Mysuru Express),
 * otherwise renders transparent restaurant logo on the LEFT + Title/Tagline/Address on the RIGHT.
 */
async function buildThermalHeaderRasterEscPos(restaurant, targetDots = 384, rasterFormat = 'gs-v-0') {
  if (typeof document === 'undefined') return null;

  const width = targetDots >= 500 ? 576 : 384;
  const customBannerSrc = String(
    restaurant?.printerHeaderImage ||
    (restaurant?.id === 'mysuru-express' ? '/mysuru-express-printer-header.png' : '')
  ).trim();

  if (customBannerSrc) {
    const bannerKey = `banner::${width}::${rasterFormat}::${customBannerSrc}`;
    if (headerRasterCache.has(bannerKey)) {
      return headerRasterCache.get(bannerKey);
    }
    const bannerImg = await loadLogoImage(customBannerSrc);
    if (bannerImg) {
      try {
        const iw = bannerImg.naturalWidth || bannerImg.width || width;
        const ih = bannerImg.naturalHeight || bannerImg.height || 98;
        const height = Math.max(24, Math.round(ih * (width / iw)));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(bannerImg, 0, 0, width, height);
          const cmd = await encodeCanvasToEscPosRaster(canvas, rasterFormat);
          if (cmd) {
            headerRasterCache.set(bannerKey, cmd);
            return cmd;
          }
        }
      } catch {
        // Fallback cleanly to generated header below
      }
    }
  }

  const logoSrc = String(restaurant?.logo || restaurant?.logoWhite || '').trim();
  if (!logoSrc) return null;

  const { displayName, detailEntries } = getThermalHeaderMeta(restaurant, width >= 500 ? 48 : 32);
  const cacheKey = `${logoSrc}::${width}::${rasterFormat}::${displayName}::${detailEntries.map(d => d.text).join('|')}`;
  if (headerRasterCache.has(cacheKey)) {
    return headerRasterCache.get(cacheKey);
  }

  const logoSize = width >= 500 ? 116 : 86;
  const logoCanvas = await buildTransparentLogoCanvas(logoSrc, logoSize);
  if (!logoCanvas) return null;

  try {
    const logoX = width >= 500 ? 8 : 4;
    const textX = logoX + logoSize + (width >= 500 ? 16 : 12);
    const textMaxWidth = width - textX - 6;

    const measureCanvas = document.createElement('canvas');
    measureCanvas.width = width;
    measureCanvas.height = 200;
    const mCtx = measureCanvas.getContext('2d');
    if (!mCtx) return null;

    // Fit restaurant title nicely on right side
    let titleFontSize = width >= 500 ? 34 : 25;
    const minTitleFontSize = width >= 500 ? 22 : 18;
    while (titleFontSize > minTitleFontSize) {
      mCtx.font = `800 ${titleFontSize}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
      if (mCtx.measureText(displayName).width <= textMaxWidth) break;
      titleFontSize -= 1;
    }
    mCtx.font = `800 ${titleFontSize}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    const titleLines = wrapCanvasTextLines(mCtx, displayName, textMaxWidth);
    const titleLineHeight = Math.round(titleFontSize * 1.15);

    const detailFontSize = width >= 500 ? 20 : 16;
    const detailLineHeight = width >= 500 ? 25 : 20;
    mCtx.font = `700 ${detailFontSize}px "Helvetica Neue", Arial, sans-serif`;
    const detailLines = [];
    detailEntries.forEach(({ text }) => {
      wrapCanvasTextLines(mCtx, text, textMaxWidth).forEach(line => detailLines.push(line));
    });

    const totalTextHeight =
      titleLines.length * titleLineHeight +
      (detailLines.length > 0 ? 4 + detailLines.length * detailLineHeight : 0);

    const height = Math.max(logoSize + 8, Math.ceil(totalTextHeight) + 12);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Pure white thermal paper background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Draw transparent black-ink logo centered vertically on the LEFT
    const logoY = Math.floor((height - logoSize) / 2);
    ctx.drawImage(logoCanvas, logoX, logoY);

    // Draw restaurant name + tagline + address vertically centered on the RIGHT
    let cursorY = Math.max(4, Math.floor((height - totalTextHeight) / 2));
    ctx.fillStyle = '#000000';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    ctx.font = `800 ${titleFontSize}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    titleLines.forEach(line => {
      ctx.fillText(line, textX, cursorY);
      cursorY += titleLineHeight;
    });

    if (detailLines.length > 0) {
      cursorY += 4;
      ctx.font = `700 ${detailFontSize}px "Helvetica Neue", Arial, sans-serif`;
      detailLines.forEach(line => {
        ctx.fillText(line, textX, cursorY);
        cursorY += detailLineHeight;
      });
    }

    const cmd = await encodeCanvasToEscPosRaster(canvas, rasterFormat);
    if (!cmd) return null;
    headerRasterCache.set(cacheKey, cmd);
    return cmd;
  } catch {
    return null;
  }
}

function buildEscPosFourColRow(name, qty, unitPrice, totalAmount) {
  const itemWidth = 23;
  const qtyCol = String(qty).padStart(4);
  const unitCol = Number(unitPrice || 0).toFixed(2).padStart(9);
  const amtCol = Number(totalAmount || 0).toFixed(2).padStart(9);
  const nameLines = wrapThermalText(toAsciiClean(name) || 'Item', itemWidth);
  const firstLine = (nameLines[0] || '').padEnd(itemWidth);
  const extraLines = nameLines.slice(1).map((line) => `  ${line}`);
  return [`${firstLine} ${qtyCol} ${unitCol} ${amtCol}`, ...extraLines].join('\r\n');
}

/**
 * Compact internal Hotel / Kitchen KOT Slip (Slip 2) for Mysuru Express Swiggy/Zomato orders
 * Matches compact zero-logo, zero-price layout with hardware auto-cut.
 */
export function buildDeliveryKotSlipEscPosBuffer(order, paperWidth = '58mm', restaurant = null) {
  const encoder = new TextEncoder();
  const is80 = paperWidth === '80mm';
  const cols = is80 ? 48 : 32;
  const itemColWidth = is80 ? 28 : 18;
  const noteColWidth = is80 ? 14 : 8;
  const qtyColWidth = 4;
  const noteHeader = is80 ? 'Special Note' : 'Note';
  const { kotNumberLabel, channelLabel } = getDeliveryKotChannelMeta(order);
  const compactDt = formatCompactKotDateTime(order?.createdAt);
  const parts = [];

  // Fresh ESC @ reset after Slip 1 cut + Center align
  parts.push(new Uint8Array([0x1b, 0x40, 0x1b, 0x61, 0x01]));
  parts.push(encoder.encode(`${compactDt}\r\n`));

  // Bold KOT number & Platform / Order ID
  parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
  parts.push(encoder.encode(`${toAsciiClean(kotNumberLabel)}\r\n`));
  parts.push(encoder.encode(`${toAsciiClean(channelLabel)}\r\n`));
  parts.push(new Uint8Array([0x1b, 0x45, 0x00]));

  // Left align + dotted separator
  parts.push(new Uint8Array([0x1b, 0x61, 0x00]));
  parts.push(encoder.encode(`${'.'.repeat(cols)}\r\n`));

  // Header: Item | Special Note | Qty.
  parts.push(
    encoder.encode(
      `${'Item'.padEnd(itemColWidth)} ${noteHeader.padEnd(noteColWidth)} ${'Qty.'.padStart(qtyColWidth)}\r\n`
    )
  );

  const overflowNotes = [];
  (order?.items || []).forEach((it) => {
    const qty = getKotItemQuantity(it, restaurant);
    const rawItemNote = toAsciiClean(it?.specialNote || it?.note || it?.notes || it?.instructions || '');
    const kotDisplayName = toAsciiClean(formatReceiptItemDisplayName(it, { isKot: true, restaurant })) || 'Item';
    const nameLines = wrapThermalText(kotDisplayName, itemColWidth);
    const firstName = (nameLines[0] || '').padEnd(itemColWidth);
    let inlineNote = '--';
    if (rawItemNote) {
      if (rawItemNote.length <= noteColWidth) {
        inlineNote = rawItemNote;
      } else {
        inlineNote = 'See below';
        overflowNotes.push(`${kotDisplayName}: ${rawItemNote}`);
      }
    }

    // Bold dish name, normal note & qty
    parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
    parts.push(encoder.encode(firstName));
    parts.push(new Uint8Array([0x1b, 0x45, 0x00]));
    parts.push(encoder.encode(` ${inlineNote.padEnd(noteColWidth)} ${String(qty).padStart(qtyColWidth)}\r\n`));

    if (nameLines.length > 1) {
      parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
      nameLines.slice(1).forEach((line) => {
        parts.push(encoder.encode(`  ${line}\r\n`));
      });
      parts.push(new Uint8Array([0x1b, 0x45, 0x00]));
    }
  });

  const cleanOrderNote = toAsciiClean(order?.notes);
  if (cleanOrderNote || overflowNotes.length > 0) {
    parts.push(encoder.encode(`${'-'.repeat(cols)}\r\n`));
    if (cleanOrderNote) {
      wrapThermalText(`Note: ${cleanOrderNote}`, cols).forEach((line) => {
        parts.push(encoder.encode(`${line}\r\n`));
      });
    }
    overflowNotes.forEach((nLine) => {
      wrapThermalText(nLine, cols).forEach((line) => {
        parts.push(encoder.encode(`${line}\r\n`));
      });
    });
  }

  if (is80) {
    // Feed past tear bar + GS V 66 0 partial auto-cut for 80mm autocut printers
    parts.push(new Uint8Array([0x1b, 0x64, 0x04, 0x1d, 0x56, 0x42, 0x00]));
  } else {
    parts.push(new Uint8Array([0x1b, 0x64, 0x03]));
  }

  return concatUint8Arrays(parts);
}

/**
 * Build raw ESC/POS binary command buffer for 58mm (32-col) or 80mm (48-col, Auto-Cut) thermal printers
 */
export function buildEscPosBuffer(order, restaurant, headerRasterBytes = null, paperWidth = '58mm', options = {}) {
  const encoder = new TextEncoder();
  const cols = paperWidth === '80mm' ? 48 : 32;
  const sepEq = '='.repeat(cols);
  const sepDash = '-'.repeat(cols);
  const qtyColWidth = 3;
  const priceColWidth = paperWidth === '80mm' ? 9 : 7;
  const itemColWidth = cols - 1 - qtyColWidth - 1 - priceColWidth;
  const dualDelivery = !options?.singleSlipOnly && shouldPrintDualDeliverySlips(order, restaurant);
  const useFourCol80 = dualDelivery && paperWidth === '80mm';
  const cleanCustomerName = getCleanReceiptCustomerName(order?.customerName);
  const totalQty = getTotalItemsQty(order);

  const { titleLines, detailEntries } = getThermalHeaderMeta(restaurant, cols);
  const { dateOnly, timeOnly } = formatReceiptDateTime(order.createdAt);

  const parts = [];

  // ESC @ : Initialize printer
  parts.push(new Uint8Array([0x1b, 0x40]));

  // ESC a 1 : Center align
  parts.push(new Uint8Array([0x1b, 0x61, 0x01]));

  if (headerRasterBytes && headerRasterBytes.length > 0) {
    // Full side-by-side header (Transparent Logo LEFT + Restaurant Name & Details RIGHT)
    parts.push(headerRasterBytes);
    parts.push(encoder.encode('\r\n'));
  } else {
    // Fallback centered text header when no logo image is available
    parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
    parts.push(new Uint8Array([0x1d, 0x21, 0x01]));
    titleLines.forEach(line => {
      parts.push(encoder.encode(`${line}\r\n`));
    });

    parts.push(new Uint8Array([0x1d, 0x21, 0x00]));
    parts.push(new Uint8Array([0x1b, 0x45, 0x00]));
    parts.push(new Uint8Array([0x1b, 0x47, 0x00]));
    parts.push(new Uint8Array([0x1b, 0x21, 0x00]));

    detailEntries.forEach(({ text }) => {
      parts.push(encoder.encode(`${text}\r\n`));
    });
  }

  parts.push(encoder.encode(`${sepEq}\r\n`));

  // ESC a 0 : Left align
  parts.push(new Uint8Array([0x1b, 0x61, 0x00]));
  const sourceMeta = getOrderSourceReceiptMeta(order);
  if (sourceMeta.bannerLabel) {
    parts.push(new Uint8Array([0x1b, 0x61, 0x01])); // Center
    parts.push(new Uint8Array([0x1b, 0x45, 0x01])); // Bold ON
    parts.push(new Uint8Array([0x1d, 0x21, 0x01])); // Double Height
    parts.push(encoder.encode(`${sourceMeta.bannerLabel}\r\n`));
    parts.push(new Uint8Array([0x1d, 0x21, 0x00])); // Normal
    parts.push(new Uint8Array([0x1b, 0x45, 0x00])); // Bold OFF
    parts.push(new Uint8Array([0x1b, 0x61, 0x00])); // Back to Left
    parts.push(encoder.encode(`${sepDash}\r\n`));
  }
  const cleanPlatformId = sourceMeta.platformIdLabel
    ? sourceMeta.platformIdLabel.replace(/^[^:]+:\s*/, '')
    : '';
  if (dualDelivery) {
    if (cleanCustomerName) {
      parts.push(encoder.encode(`Name: ${cleanCustomerName}\r\n`));
      parts.push(encoder.encode(`${sepDash}\r\n`));
    }
    parts.push(encoder.encode(`${formatTwoColumns(`Token: ${order.id}`, cleanPlatformId, cols)}\r\n`));
  } else {
    parts.push(encoder.encode(`${formatTwoColumns(`Token: ${order.id}`, sourceMeta.rightOrderTag, cols)}\r\n`));
    if (sourceMeta.platformIdLabel) {
      parts.push(encoder.encode(`${sourceMeta.platformIdLabel}\r\n`));
    }
  }
  parts.push(encoder.encode(`${formatTwoColumns(`Date: ${dateOnly}`, timeOnly, cols)}\r\n`));
  if (sourceMeta.paymentLabel) {
    const payModeText = dualDelivery && sourceMeta.isDelivery ? 'PREPAID ONLINE' : sourceMeta.paymentLabel;
    parts.push(encoder.encode(`${formatTwoColumns('Payment Mode:', payModeText, cols)}\r\n`));
  }
  parts.push(encoder.encode(`${sepDash}\r\n`));

  if (useFourCol80) {
    parts.push(
      encoder.encode(`${'Item'.padEnd(23)} ${'Qty.'.padStart(4)} ${'Price'.padStart(9)} ${'Amount'.padStart(9)}\r\n`)
    );
    parts.push(encoder.encode(`${sepDash}\r\n`));
    (order.items || []).forEach(it => {
      const qty = it.quantity || 1;
      const unitPrice = Number(it.price) || 0;
      const itemTotal = unitPrice * qty;
      const billItemName = formatReceiptItemDisplayName(it, { isKot: false, restaurant });
      parts.push(encoder.encode(`${buildEscPosFourColRow(billItemName, qty, unitPrice, itemTotal)}\r\n`));
    });
  } else {
    // Clean Table Header in standard crisp Font A (no smudged bold)
    parts.push(encoder.encode(`${'Item'.padEnd(itemColWidth)} ${'Qty'.padStart(qtyColWidth)} ${'Total'.padStart(priceColWidth)}\r\n`));
    parts.push(encoder.encode(`${sepDash}\r\n`));

    // Item List in standard Font A with straight Qty and straight "Rs." column
    (order.items || []).forEach(it => {
      const itemTotal = (it.price || 0) * (it.quantity || 1);
      const billItemName = formatReceiptItemDisplayName(it, { isKot: false, restaurant });
      parts.push(encoder.encode(`${formatItemRow(billItemName, it.quantity || 1, itemTotal, cols, 'Rs.', priceColWidth, qtyColWidth)}\r\n`));
    });
  }

  const { subtotal, discountAmount, discountLabel, finalTotal } = getReceiptTotalsSummary(order);
  parts.push(encoder.encode(`${sepDash}\r\n`));
  if (dualDelivery) {
    parts.push(
      encoder.encode(`${formatTwoColumns(`Total Qty: ${totalQty}`, `Sub Total: ${formatFixedPrice('Rs.', subtotal, priceColWidth)}`, cols)}\r\n`)
    );
  } else {
    parts.push(encoder.encode(`${formatTwoColumns('Subtotal:', formatFixedPrice('Rs.', subtotal, priceColWidth), cols)}\r\n`));
  }
  if (discountAmount > 0) {
    parts.push(encoder.encode(`${formatTwoColumns(discountLabel, formatFixedPrice('-Rs.', discountAmount, priceColWidth), cols)}\r\n`));
  }
  parts.push(encoder.encode(`${sepDash}\r\n`));

  // Grand Total - Double Height & Bold with straight Rs. spacing
  parts.push(new Uint8Array([0x1b, 0x45, 0x01])); // Bold
  parts.push(new Uint8Array([0x1d, 0x21, 0x01])); // Double Height
  parts.push(encoder.encode(`${formatTwoColumns(dualDelivery ? 'Grand Total:' : 'TOTAL BILL:', formatFixedPrice('Rs.', finalTotal, priceColWidth), cols)}\r\n`));
  parts.push(new Uint8Array([0x1d, 0x21, 0x00])); // Normal
  parts.push(new Uint8Array([0x1b, 0x45, 0x00])); // Bold OFF

  parts.push(encoder.encode(`${sepEq}\r\n`));

  if (order.notes) {
    parts.push(encoder.encode(`Kitchen Note: ${order.notes}\r\n`));
    parts.push(encoder.encode(`${sepDash}\r\n`));
  }

  // Footer: Center
  parts.push(new Uint8Array([0x1b, 0x61, 0x01]));
  parts.push(encoder.encode('Thank you for dining with us!\r\n'));
  parts.push(encoder.encode('Please visit again\r\n'));

  if (paperWidth === '80mm') {
    // Feed past tear bar + GS V 66 0 partial auto-cut for 80mm autocut printers (Helett H80I)
    parts.push(new Uint8Array([0x1b, 0x64, 0x04, 0x1d, 0x56, 0x42, 0x00]));
  } else {
    // Minimal feed (2 lines) so text clears the tear bar without wasting blank paper
    parts.push(new Uint8Array([0x1b, 0x64, 0x02]));
  }

  if (dualDelivery) {
    if (paperWidth !== '80mm') {
      parts.push(new Uint8Array([0x1b, 0x61, 0x01]));
      parts.push(encoder.encode(`${'- - - - - TEAR HERE - - - - -'}\r\n`));
    }
    parts.push(buildDeliveryKotSlipEscPosBuffer(order, paperWidth, restaurant));
  }

  return concatUint8Arrays(parts);
}

/**
 * Group orders chronologically by calendar day for multi-day business summary slips
 */
function groupOrdersByDay(orders = []) {
  const dayMap = {};
  const sortedAsc = [...orders].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
  sortedAsc.forEach(o => {
    if (!o.createdAt) return;
    const d = new Date(o.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!dayMap[key]) {
      const { dateOnly } = formatReceiptDateTime(o.createdAt);
      dayMap[key] = { key, dateLabel: dateOnly, count: 0, revenue: 0 };
    }
    dayMap[key].count += 1;
    dayMap[key].revenue += Number(o.totalAmount) || 0;
  });
  return Object.values(dayMap);
}

/**
 * Build raw 58mm ESC/POS business sales history report buffer (32-col Font A)
 * Includes Summary, Day-Wise breakdown (for multi-day/week/10-day ranges), and Item-Wise sales.
 */
export function buildBusinessReportEscPosBuffer({
  restaurant,
  reportMode = 'regular',
  periodLabel = 'ALL TIME',
  filteredOrders = [],
  metrics = {}
}) {
  const encoder = new TextEncoder();
  const { titleLines } = getThermalHeaderMeta(restaurant);
  const branchName = String(restaurant?.branchName || '').replace(/[^\x20-\x7E]/g, '').trim();
  const { dateOnly, timeOnly } = formatReceiptDateTime(new Date().toISOString());

  const dayGroups = groupOrdersByDay(filteredOrders);
  const topItems = metrics.topItems || [];
  const totalRevenue = metrics.totalRevenue || 0;
  const maxMoney = Math.max(
    totalRevenue,
    metrics.avgOrderValue || 0,
    ...topItems.map(i => i.revenue || 0),
    ...dayGroups.map(d => d.revenue || 0)
  );
  const priceWidth = Math.max(8, `Rs.${maxMoney}`.length);
  const maxQty = Math.max(1, ...topItems.map(i => i.quantity || 0));
  const qtyWidth = Math.max(3, `x${maxQty}`.length);

  const parts = [];
  parts.push(new Uint8Array([0x1b, 0x40])); // Initialize
  parts.push(new Uint8Array([0x1b, 0x61, 0x01])); // Center

  // Cafe Header matching Customer Bill style
  parts.push(new Uint8Array([0x1b, 0x45, 0x01, 0x1d, 0x21, 0x01]));
  titleLines.forEach(line => {
    parts.push(encoder.encode(`${line}\r\n`));
  });
  parts.push(new Uint8Array([0x1d, 0x21, 0x00, 0x1b, 0x45, 0x00]));
  if (branchName) {
    wrapThermalText(branchName, 32).forEach(line => {
      parts.push(encoder.encode(`${line}\r\n`));
    });
  }
  parts.push(encoder.encode('BUSINESS SALES REPORT\r\n'));
  parts.push(encoder.encode('================================\r\n'));

  // Filter & Print Metadata
  parts.push(new Uint8Array([0x1b, 0x61, 0x00])); // Left
  parts.push(encoder.encode(`${formatTwoColumns('Type:', reportMode === 'hd' ? 'COC HD Hotel' : 'Regular Cafe')}\r\n`));
  parts.push(encoder.encode(`${formatTwoColumns('Period:', periodLabel)}\r\n`));
  parts.push(encoder.encode(`${formatTwoColumns(`Date: ${dateOnly}`, timeOnly)}\r\n`));
  parts.push(encoder.encode('================================\r\n'));

  // Overall Business Summary
  parts.push(encoder.encode(`${formatTwoColumns('Total Orders:', String(metrics.totalOrders || 0))}\r\n`));
  parts.push(encoder.encode(`${formatTwoColumns('  Completed:', String(metrics.completedCount || 0))}\r\n`));
  parts.push(encoder.encode(`${formatTwoColumns('  In Kitchen:', String(metrics.activeCount || 0))}\r\n`));
  parts.push(encoder.encode(`${formatTwoColumns('Avg Order Value:', formatFixedPrice('Rs.', metrics.avgOrderValue || 0, priceWidth))}\r\n`));
  parts.push(encoder.encode('--------------------------------\r\n'));
  parts.push(encoder.encode(`${formatTwoColumns(`Cash (${metrics.cashCount || 0}):`, formatFixedPrice('Rs.', metrics.cashRevenue || 0, priceWidth))}\r\n`));
  parts.push(encoder.encode(`${formatTwoColumns(`UPI (${metrics.upiCount || 0}):`, formatFixedPrice('Rs.', metrics.upiRevenue || 0, priceWidth))}\r\n`));
  if ((metrics.unmarkedCount || 0) > 0) {
    parts.push(encoder.encode(`${formatTwoColumns(`Unmarked (${metrics.unmarkedCount}):`, formatFixedPrice('Rs.', metrics.unmarkedRevenue || 0, priceWidth))}\r\n`));
  }
  parts.push(encoder.encode('--------------------------------\r\n'));

  parts.push(new Uint8Array([0x1b, 0x45, 0x01, 0x1d, 0x21, 0x01]));
  parts.push(encoder.encode(`${formatTwoColumns('TOTAL REVENUE:', formatFixedPrice('Rs.', totalRevenue, priceWidth))}\r\n`));
  parts.push(new Uint8Array([0x1d, 0x21, 0x00, 0x1b, 0x45, 0x00]));

  // Multi-Day / Week / 10-Day Breakdown (only when span covers > 1 active day)
  if (dayGroups.length > 1) {
    const ordWidth = Math.max(3, ...dayGroups.map(d => String(d.count).length));
    const dateColWidth = 32 - 1 - ordWidth - 1 - priceWidth;
    parts.push(encoder.encode('================================\r\n'));
    parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
    parts.push(encoder.encode(`DAY-WISE SALES (${dayGroups.length} DAYS)\r\n`));
    parts.push(new Uint8Array([0x1b, 0x45, 0x00]));
    parts.push(encoder.encode('--------------------------------\r\n'));
    parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
    parts.push(encoder.encode(`${'Date'.padEnd(dateColWidth)} ${'Ord'.padStart(ordWidth)} ${'Total'.padStart(priceWidth)}\r\n`));
    parts.push(new Uint8Array([0x1b, 0x45, 0x00]));
    parts.push(encoder.encode('--------------------------------\r\n'));

    dayGroups.forEach(day => {
      const row = `${day.dateLabel.padEnd(dateColWidth)} ${String(day.count).padStart(ordWidth)} ${formatFixedPrice('Rs.', day.revenue, priceWidth)}`;
      parts.push(encoder.encode(`${row}\r\n`));
    });
  }

  // Item-Wise Sales Breakdown
  if (topItems.length > 0) {
    const itemNameWidth = 32 - 1 - qtyWidth - 1 - priceWidth;
    const totalUnits = topItems.reduce((sum, i) => sum + (i.quantity || 0), 0);

    parts.push(encoder.encode('================================\r\n'));
    parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
    parts.push(encoder.encode('ITEM-WISE SALES\r\n'));
    parts.push(new Uint8Array([0x1b, 0x45, 0x00]));
    parts.push(encoder.encode('--------------------------------\r\n'));
    parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
    parts.push(encoder.encode(`${'Item'.padEnd(itemNameWidth)} ${'Qty'.padStart(qtyWidth)} ${'Total'.padStart(priceWidth)}\r\n`));
    parts.push(new Uint8Array([0x1b, 0x45, 0x00]));
    parts.push(encoder.encode('--------------------------------\r\n'));

    topItems.forEach(it => {
      parts.push(encoder.encode(`${formatItemRow(it.name, it.quantity || 0, it.revenue || 0, 32, 'Rs.', priceWidth, qtyWidth)}\r\n`));
    });

    parts.push(encoder.encode('--------------------------------\r\n'));
    parts.push(encoder.encode(`${formatTwoColumns('TOTAL ITEMS SOLD:', String(totalUnits))}\r\n`));
    parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
    parts.push(encoder.encode(`${formatTwoColumns('TOTAL REVENUE:', formatFixedPrice('Rs.', totalRevenue, priceWidth))}\r\n`));
    parts.push(new Uint8Array([0x1b, 0x45, 0x00]));
  }

  parts.push(encoder.encode('================================\r\n'));
  parts.push(new Uint8Array([0x1b, 0x61, 0x01])); // Center
  parts.push(encoder.encode('Generated by COC POS\r\n'));
  parts.push(new Uint8Array([0x1b, 0x64, 0x02])); // 2-line feed

  return concatUint8Arrays(parts);
}

let activeSerialPort = null;
let selectedSerialPort = null;
let serialWriteMutex = Promise.resolve();
let lastWorkingSerialBaud = 115200;

function runSerialExclusive(fn) {
  const next = serialWriteMutex.then(fn, fn);
  serialWriteMutex = next.catch(() => {});
  return next;
}

function pickBestAuthorizedSerialPort(ports = []) {
  if (!Array.isArray(ports) || ports.length === 0) return null;
  const connectedPorts = ports.filter(p => p && p.connected !== false);
  const pool = connectedPorts.length > 0 ? connectedPorts : ports;

  // Prefer actual Bluetooth SPP or USB serial adapters over OS dummy ports like Bluetooth-Incoming-Port
  const identified = pool.find(p => {
    const info = typeof p.getInfo === 'function' ? p.getInfo() : {};
    return Boolean(info?.bluetoothServiceClassId || info?.usbVendorId);
  });
  if (identified) return identified;

  // If multiple virtual/cu ports exist without IDs, prefer the most recently added port
  return pool[pool.length - 1];
}

export async function selectSerialPrinterPort() {
  if (typeof navigator === 'undefined' || !navigator.serial) {
    throw new Error('Web Serial is not supported in this browser. Please use Google Chrome.');
  }
  const port = await navigator.serial.requestPort();
  selectedSerialPort = port;
  return true;
}

async function openSerialWithFallback(port) {
  if (port.readable && port.writable) {
    return;
  }
  if (port.readable || port.writable) {
    try {
      await withBleTimeout(port.close(), 3000, 'Serial port close timed out');
    } catch {
      // ignore stale close
    }
  }

  const bauds = Array.from(new Set([lastWorkingSerialBaud, 115200, 9600, 460800]));
  let lastErr = null;
  for (const baudRate of bauds) {
    try {
      await withBleTimeout(
        port.open({ baudRate }),
        6000,
        'Serial printer port took too long to open. Turn printer OFF/ON and retry.'
      );
      lastWorkingSerialBaud = baudRate;
      return;
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('already open') || msg.includes('is open')) {
        return;
      }
      if (msg.includes('already in progress')) {
        await new Promise(res => setTimeout(res, 700));
        if (port.readable || port.writable) return;
        throw new Error('Serial printer port is busy opening. Wait a second and click Print Bill again.', { cause: err });
      }
      lastErr = err;
    }
  }
  throw lastErr || new Error('Could not open serial printer port.');
}

async function writeSerialBufferSafely(port, buffer) {
  let writer = null;
  try {
    writer = port.writable.getWriter();
    await withBleTimeout(
      writer.write(buffer),
      10000,
      'Printer did not respond while sending bill. Turn printer OFF/ON or change Serial Port.'
    );
    await withBleTimeout(
      writer.close(),
      10000,
      'Bluetooth/Serial transfer timed out before finishing. Check Seznik Veer power or click Change Port.'
    );
  } finally {
    if (writer) {
      try {
        writer.releaseLock();
      } catch {
        // ignore lock release
      }
    }
  }
}

/**
 * Send any ESC/POS binary buffer over Web Serial (Desktop Chrome/Edge)
 */
async function sendBufferViaWebSerial(buffer, onStatusUpdate = () => {}, forceSelect = false) {
  if (!navigator.serial) {
    throw new Error('Web Serial is not supported in this browser. Please use Google Chrome.');
  }

  return runSerialExclusive(async () => {
    let port = forceSelect ? null : (selectedSerialPort || activeSerialPort);

    // 1. If no active port or user requested re-select
    if (!port || forceSelect) {
      if (!forceSelect) {
        try {
          const authorizedPorts = await navigator.serial.getPorts();
          port = pickBestAuthorizedSerialPort(authorizedPorts);
          if (port) {
            selectedSerialPort = port;
          }
        } catch {
          // fallback
        }
      }

      if (!port) {
        onStatusUpdate('Select Seznik-Veer printer port and click Connect...');
        port = await navigator.serial.requestPort();
        selectedSerialPort = port;
      }
    }

    onStatusUpdate('Connecting to thermal printer...');

    try {
      await openSerialWithFallback(port);

      try {
        await withBleTimeout(
          port.setSignals({ dataTerminalReady: true, requestToSend: true }),
          1500,
          'Signal set skipped'
        );
      } catch (sigErr) {
        console.warn('Signal set skipped:', sigErr);
      }

      activeSerialPort = port;

      onStatusUpdate('Printing to Seznik Veer...');
      await writeSerialBufferSafely(port, buffer);

      // Allow Bluetooth RFCOMM radio buffer to fully transmit over the air
      await new Promise(res => setTimeout(res, 1200));

      onStatusUpdate('Print complete!');
      return true;
    } catch (err) {
      activeSerialPort = null;
      if (selectedSerialPort === port) {
        selectedSerialPort = null;
      }
      throw err;
    } finally {
      try {
        await withBleTimeout(port.close(), 3500, 'Port close timed out');
      } catch (closeErr) {
        console.warn('Port close error:', closeErr);
      }
      if (activeSerialPort === port) {
        activeSerialPort = null;
      }
    }
  });
}

export async function buildEscPosBufferWithLogo(order, restaurant, options = {}) {
  const scope = getOrderPrinterScope(order);
  const paperWidth = getPrinterPaperWidth(restaurant?.id, scope);
  const targetDots = paperWidth === '80mm' ? 576 : 384;
  const rasterFormat = options?.rasterFormat === 'gs-l' ? 'gs-l' : 'gs-v-0';
  const headerRasterBytes = await buildThermalHeaderRasterEscPos(restaurant, targetDots, rasterFormat);
  return buildEscPosBuffer(order, restaurant, headerRasterBytes, paperWidth);
}

function escapeReceiptHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function resolveInlineReceiptImageUrl(src) {
  const raw = String(src || '').trim();
  if (!raw || typeof window === 'undefined') return '';
  if (raw.startsWith('data:')) return raw;
  const img = await loadLogoImage(raw);
  if (img) {
    try {
      const iw = img.naturalWidth || img.width || 384;
      const ih = img.naturalHeight || img.height || 100;
      const canvas = document.createElement('canvas');
      canvas.width = iw;
      canvas.height = ih;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, iw, ih);
        ctx.drawImage(img, 0, 0, iw, ih);
        return canvas.toDataURL('image/png');
      }
    } catch {
      // fall through to absolute URL
    }
  }
  try {
    return new URL(raw, window.location.origin).href;
  } catch {
    return raw;
  }
}

function buildThermalHtmlShell(bodyHtml, paperWidth = '80mm') {
  const is80 = paperWidth === '80mm';
  const paperMm = is80 ? 80 : 58;
  const printableMm = is80 ? 72 : 48;
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: ${paperMm}mm auto; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    color: #000;
    font-family: "Segoe UI", Arial, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .slip {
    width: ${printableMm}mm;
    margin: 0 auto;
    padding: 2mm 1mm 4mm;
    font-size: ${is80 ? '12.5px' : '10.5px'};
    line-height: 1.35;
  }
  .kot-slip {
    padding: 2mm 1mm 3mm;
  }
  .banner-wrap { text-align: center; margin-bottom: 4px; }
  .banner-wrap img { width: 100%; height: auto; display: block; }
  .brand-row { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
  .brand-logo { width: ${is80 ? '54px' : '40px'}; height: ${is80 ? '54px' : '40px'}; object-fit: contain; flex-shrink: 0; }
  .brand-text h1 { margin: 0 0 2px; font-size: ${is80 ? '15px' : '12px'}; font-weight: 800; line-height: 1.15; }
  .brand-text p { margin: 0; font-size: ${is80 ? '10px' : '8.5px'}; font-weight: 600; }
  .sep-eq { border-top: 2px solid #000; margin: 5px 0; }
  .sep-dash { border-top: 1px dashed #000; margin: 4px 0; }
  .sep-dot { border-top: 2px dotted #000; margin: 4px 0; }
  .meta-row { display: flex; justify-content: space-between; font-weight: 600; font-size: ${is80 ? '11.5px' : '9.5px'}; margin: 1.5px 0; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th { text-align: left; font-weight: 800; font-size: ${is80 ? '11.5px' : '9.5px'}; padding: 2px 0; }
  td { padding: 2.5px 0; vertical-align: top; font-weight: 600; }
  .col-item { width: 60%; word-break: break-word; padding-right: 4px; }
  .col-qty { width: 14%; text-align: center; white-space: nowrap; }
  .col-amt { width: 26%; text-align: right; white-space: nowrap; }
  .col4-item { width: 46%; word-break: break-word; padding-right: 4px; }
  .col4-qty { width: 12%; text-align: center; white-space: nowrap; }
  .col4-price { width: 20%; text-align: right; white-space: nowrap; }
  .col4-amt { width: 22%; text-align: right; white-space: nowrap; }
  .kot-head { text-align: center; font-size: ${is80 ? '12.5px' : '10.5px'}; line-height: 1.3; margin-bottom: 2px; }
  .kot-head-num { font-weight: 800; }
  .kot-head-chan { font-weight: 800; font-size: ${is80 ? '13px' : '11px'}; }
  .kot-item { width: 52%; word-break: break-word; padding-right: 4px; font-weight: 800; }
  .kot-note { width: 32%; word-break: break-word; padding-right: 4px; font-weight: 600; }
  .kot-qty { width: 16%; text-align: right; white-space: nowrap; font-weight: 700; }
  .total-row { display: flex; justify-content: space-between; align-items: baseline; font-size: ${is80 ? '15.5px' : '13px'}; font-weight: 900; padding: 2px 0; }
  .note-box { font-size: ${is80 ? '11px' : '9.5px'}; font-weight: 700; margin: 3px 0; }
  .footer { text-align: center; font-size: ${is80 ? '11px' : '9.5px'}; font-weight: 600; margin-top: 4px; }
  .slip-page-break { page-break-after: always; break-after: page; }
</style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`;
}

export function buildWindowsDeliveryKotInnerHtml(order, restaurant = null) {
  const { kotNumberLabel, channelLabel } = getDeliveryKotChannelMeta(order);
  const compactDt = formatCompactKotDateTime(order?.createdAt);

  const itemsHtml = (order?.items || []).map((it) => {
    const qty = getKotItemQuantity(it, restaurant);
    const itemNote = String(it?.specialNote || it?.note || it?.notes || it?.instructions || '').trim() || '--';
    const kotItemName = formatReceiptItemDisplayName(it, { isKot: true, restaurant });
    return `
      <tr>
        <td class="kot-item">${escapeReceiptHtml(kotItemName)}</td>
        <td class="kot-note">${escapeReceiptHtml(itemNote)}</td>
        <td class="kot-qty">${qty}</td>
      </tr>
    `;
  }).join('');

  return `
  <div class="slip kot-slip">
    <div class="kot-head">
      <div>${escapeReceiptHtml(compactDt)}</div>
      <div class="kot-head-num">${escapeReceiptHtml(kotNumberLabel)}</div>
      <div class="kot-head-chan">${escapeReceiptHtml(channelLabel)}</div>
    </div>
    <div class="sep-dot"></div>
    <table>
      <thead>
        <tr>
          <th class="kot-item" style="font-weight:700;">Item</th>
          <th class="kot-note">Special Note</th>
          <th class="kot-qty">Qty.</th>
        </tr>
      </thead>
      <tbody>
        ${itemsHtml}
      </tbody>
    </table>
    ${order?.notes ? `<div class="sep-dash"></div><div class="note-box">Note: ${escapeReceiptHtml(order.notes)}</div>` : ''}
  </div>`;
}

export function buildWindowsDeliveryKotHtml(order, paperWidth = '80mm', restaurant = null) {
  return buildThermalHtmlShell(buildWindowsDeliveryKotInnerHtml(order, restaurant), paperWidth);
}

async function buildWindowsThermalReceiptInnerHtml(order, restaurant, paperWidth = '80mm') {
  const is80 = paperWidth === '80mm';
  const { titleLines, detailEntries } = getThermalHeaderMeta(restaurant, is80 ? 48 : 32);
  const { dateOnly, timeOnly } = formatReceiptDateTime(order.createdAt);
  const currency = restaurant?.currency || '₹';
  const dualDelivery = shouldPrintDualDeliverySlips(order, restaurant);
  const cleanCustomerName = getCleanReceiptCustomerName(order?.customerName);
  const totalQty = getTotalItemsQty(order);

  const customBannerSrc = String(
    restaurant?.printerHeaderImage ||
    (restaurant?.id === 'mysuru-express' ? '/mysuru-express-printer-header.png' : '')
  ).trim();
  const resolvedBannerUrl = customBannerSrc ? await resolveInlineReceiptImageUrl(customBannerSrc) : '';
  const fallbackLogoRaw = !resolvedBannerUrl ? String(restaurant?.logo || restaurant?.logoWhite || '').trim() : '';
  const resolvedLogoUrl = fallbackLogoRaw ? await getTransparentPrintLogoDataUrl(fallbackLogoRaw) : '';

  const sourceMeta = getOrderSourceReceiptMeta(order);
  const cleanPlatformIdHtml = sourceMeta.platformIdLabel
    ? sourceMeta.platformIdLabel.replace(/^[^:]+:\s*/, '')
    : '';
  const payLabel = dualDelivery && sourceMeta.isDelivery ? 'PREPAID ONLINE' : sourceMeta.paymentLabel;

  const headerHtml = resolvedBannerUrl
    ? `<div class="banner-wrap"><img src="${escapeReceiptHtml(resolvedBannerUrl)}" alt="${escapeReceiptHtml(restaurant?.name || 'Receipt Header')}" /></div>`
    : `<div class="brand-row">
         ${resolvedLogoUrl ? `<img class="brand-logo" src="${escapeReceiptHtml(resolvedLogoUrl)}" alt="" />` : ''}
         <div class="brand-text">
           <h1>${titleLines.map(escapeReceiptHtml).join('<br/>')}</h1>
           ${detailEntries.map(d => `<p>${escapeReceiptHtml(d.text)}</p>`).join('')}
         </div>
       </div>`;

  const useFourCol = dualDelivery && is80;
  const itemsRows = (order.items || []).map((it) => {
    const qty = it.quantity || 1;
    const unitPrice = Number(it.price) || 0;
    const total = unitPrice * qty;
    const billItemName = formatReceiptItemDisplayName(it, { isKot: false, restaurant });
    if (useFourCol) {
      return `
      <tr>
        <td class="col4-item">${escapeReceiptHtml(billItemName)}</td>
        <td class="col4-qty">${qty}</td>
        <td class="col4-price">${unitPrice.toFixed(2)}</td>
        <td class="col4-amt">${total.toFixed(2)}</td>
      </tr>
    `;
    }
    return `
      <tr>
        <td class="col-item">${escapeReceiptHtml(billItemName)}</td>
        <td class="col-qty">x${qty}</td>
        <td class="col-amt">${escapeReceiptHtml(`${currency}${total}`)}</td>
      </tr>
    `;
  }).join('');

  const { subtotal, discountAmount, discountLabel, finalTotal } = getReceiptTotalsSummary(order);
  const tableHeaderHtml = useFourCol
    ? `<tr>
          <th class="col4-item">Item</th>
          <th class="col4-qty">Qty.</th>
          <th class="col4-price">Price</th>
          <th class="col4-amt">Amount</th>
        </tr>`
    : `<tr>
          <th class="col-item">Item</th>
          <th class="col-qty">Qty</th>
          <th class="col-amt">Total</th>
        </tr>`;

  return `
  <div class="slip">
    ${headerHtml}
    <div class="sep-eq"></div>
    ${sourceMeta.bannerLabel ? `<div style="text-align:center;font-weight:900;font-size:${is80 ? '15px' : '13px'};letter-spacing:0.06em;padding:2px 0;">${escapeReceiptHtml(sourceMeta.bannerLabel)}</div><div class="sep-dash"></div>` : ''}
    ${dualDelivery
      ? `${cleanCustomerName ? `<div class="meta-row"><span>Name: ${escapeReceiptHtml(cleanCustomerName)}</span></div><div class="sep-dash"></div>` : ''}
         <div class="meta-row"><span>Token: ${escapeReceiptHtml(order.id)}</span><span>${escapeReceiptHtml(cleanPlatformIdHtml)}</span></div>`
      : `<div class="meta-row"><span>Token: ${escapeReceiptHtml(order.id)}</span><span>${escapeReceiptHtml(sourceMeta.rightOrderTag)}</span></div>
         ${sourceMeta.platformIdLabel ? `<div class="meta-row"><span>Platform Order:</span><span>${escapeReceiptHtml(cleanPlatformIdHtml)}</span></div>` : ''}`
    }
    <div class="meta-row"><span>Date: ${escapeReceiptHtml(dateOnly)}</span><span>${escapeReceiptHtml(timeOnly)}</span></div>
    ${payLabel ? `<div class="meta-row"><span>Payment Mode:</span><span>${escapeReceiptHtml(payLabel)}</span></div>` : ''}
    <div class="sep-dash"></div>
    <table>
      <thead>
        ${tableHeaderHtml}
      </thead>
      <tbody>
        ${itemsRows}
      </tbody>
    </table>
    <div class="sep-dash"></div>
    ${dualDelivery
      ? `<div class="meta-row"><span>Total Qty: ${totalQty}</span><span>Sub Total: ${escapeReceiptHtml(`${currency}${Number(subtotal || 0).toFixed(2)}`)}</span></div>`
      : `<div class="meta-row"><span>Subtotal:</span><span>${escapeReceiptHtml(`${currency}${subtotal}`)}</span></div>`
    }
    ${discountAmount > 0 ? `<div class="meta-row"><span>${escapeReceiptHtml(discountLabel)}</span><span>${escapeReceiptHtml(`-${currency}${discountAmount}`)}</span></div>` : ''}
    <div class="sep-dash"></div>
    <div class="total-row"><span>${dualDelivery ? 'Grand Total:' : 'TOTAL BILL:'}</span><span>${escapeReceiptHtml(`${currency}${dualDelivery ? Number(finalTotal || 0).toFixed(2) : finalTotal}`)}</span></div>
    <div class="sep-eq"></div>
    ${order.notes ? `<div class="note-box">Kitchen Note: ${escapeReceiptHtml(order.notes)}</div><div class="sep-dash"></div>` : ''}
    <div class="footer">
      <div>Thank you for dining with us!</div>
      <div>Please visit again</div>
    </div>
  </div>`;
}

export async function buildWindowsThermalReceiptHtml(order, restaurant, paperWidth = '80mm') {
  const inner = await buildWindowsThermalReceiptInnerHtml(order, restaurant, paperWidth);
  return buildThermalHtmlShell(inner, paperWidth);
}

export function findBestWindowsThermalPrinter(printers = [], savedName = '') {
  if (!Array.isArray(printers) || printers.length === 0) return null;
  if (savedName) {
    const cleanSaved = String(savedName).trim().toLowerCase();
    const savedMatch = printers.find(
      p => String(p.name || '').trim().toLowerCase() === cleanSaved ||
           String(p.displayName || '').trim().toLowerCase() === cleanSaved
    );
    if (savedMatch) return savedMatch;
  }

  const getLabel = (p) => `${p.name || ''} ${p.displayName || ''} ${p.description || ''}`;
  const isInkjetSeries = (txt) => /\bepson[\s_-]*l\d{3,4}/i.test(txt);
  const epsonExact = printers.find(p => /^\s*epson\s*$/i.test(p.name || '') || /^\s*epson\s*$/i.test(p.displayName || ''));
  if (epsonExact) return epsonExact;

  const thermalPattern = /epson|tm-?[tmup]\d+|helett|h80|pos-?80|pos80|80mm|thermal|xprinter|seznik|receipt/i;
  return (
    printers.find(p => {
      const txt = getLabel(p);
      return thermalPattern.test(txt) && !isInkjetSeries(txt);
    }) ||
    printers.find(p => p.isDefault) ||
    printers[0]
  );
}

export async function printViaWindowsUsb(order, restaurant, onStatusUpdate = () => {}) {
  if (!isWindowsDesktopApp()) {
    throw new Error('Windows Silent Printer is only available inside the Windows desktop app.');
  }

  const scope = getOrderPrinterScope(order);
  if (
    getSavedEpsonLanIp(restaurant?.id, scope) &&
    typeof window.MyfoodcartWindowsPrinter?.printRawEscPosIp === 'function'
  ) {
    return printViaWindowsBridge(order, restaurant, onStatusUpdate, '', getSavedEpsonLanIp(restaurant?.id, scope));
  }

  const paperWidth = getPrinterPaperWidth(restaurant?.id, scope);
  const paperWidthMm = paperWidth === '80mm' ? 80 : 58;

  onStatusUpdate(
    scope === 'delivery'
      ? 'Connecting to Swiggy / Zomato printer...'
      : 'Detecting Windows USB / LAN thermal printer...'
  );
  const printers = await listWindowsThermalPrinters();
  if (!Array.isArray(printers) || printers.length === 0) {
    throw new Error('No Windows printer found. Check your printer connection in Windows Printers & Scanners.');
  }

  const savedName = getSavedWindowsPrinter(restaurant?.id, scope);
  let target = null;

  if (scope === 'delivery' && getSavedWindowsPrinter(restaurant?.id, 'delivery', false)) {
    const cleanSaved = String(savedName).trim().toLowerCase();
    target = printers.find(
      p => String(p.name || '').trim().toLowerCase() === cleanSaved ||
           String(p.displayName || '').trim().toLowerCase() === cleanSaved
    );
    if (!target) {
      target = findBestWindowsThermalPrinter(printers, getSavedWindowsPrinter(restaurant?.id, 'counter'));
    }
  } else {
    target = findBestWindowsThermalPrinter(printers, savedName);
  }

  const dualDelivery = shouldPrintDualDeliverySlips(order, restaurant);
  const printerLabel = target.displayName || target.name;
  onStatusUpdate(
    dualDelivery
      ? `Printing Customer Bill (${paperWidth}) to ${printerLabel}...`
      : `Printing (${paperWidth}) to ${printerLabel}...`
  );

  const html = await buildWindowsThermalReceiptHtml(order, restaurant, paperWidth);
  await window.MyfoodcartWindowsPrinter.printReceiptHtml({
    html,
    printerName: target.name,
    paperWidthMm
  });

  if (dualDelivery) {
    onStatusUpdate(`Printing Hotel KOT slip (${paperWidth}) to ${printerLabel}...`);
    const kotHtml = buildWindowsDeliveryKotHtml(order, paperWidth, restaurant);
    await window.MyfoodcartWindowsPrinter.printReceiptHtml({
      html: kotHtml,
      printerName: target.name,
      paperWidthMm
    });
  }

  const doneMsg = dualDelivery
    ? `Printed Customer Bill + Hotel Slip (${paperWidth}) to ${printerLabel}!`
    : `Printed (${paperWidth}) to ${printerLabel}!`;
  onStatusUpdate(doneMsg);
  return doneMsg;
}

/**
 * Print via Web Serial API (Chrome/Edge on Mac, Windows, Linux)
 */
export async function printViaWebSerial(order, restaurant, onStatusUpdate = () => {}, forceSelect = false) {
  const buffer = await buildEscPosBufferWithLogo(order, restaurant, { rasterFormat: 'gs-l' });
  return sendBufferViaWebSerial(buffer, onStatusUpdate, forceSelect);
}




/**
 * Run a promise with a hard timeout so Bluetooth UI state never hangs forever
 */
function withBleTimeout(promise, ms, message) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

function pickWritableCharacteristic(chars) {
  const writable = chars.filter(c => c.properties.write || c.properties.writeWithoutResponse);
  if (writable.length === 0) return null;

  for (const preferredUuid of PREFERRED_PRINT_CHARS) {
    const match = writable.find(c => c.uuid?.toLowerCase() === preferredUuid);
    if (match) return match;
  }
  // Prefer characteristics supporting writeWithoutResponse over write-only control registers
  return writable.find(c => c.properties.writeWithoutResponse) || writable[0];
}

function shortUuid(uuid = '') {
  const lower = String(uuid).toLowerCase();
  if (lower.startsWith('0000') && lower.endsWith('-0000-1000-8000-00805f9b34fb')) {
    return lower.slice(4, 8);
  }
  return lower.slice(0, 8);
}

/**
 * Find the best printer GATT data characteristic while skipping GAP/DeviceInfo/control characteristics
 */
async function findBlePrintCharacteristic(server) {
  for (const serviceUuid of PRINTER_SERVICES) {
    try {
      const service = await server.getPrimaryService(serviceUuid);
      const chars = await service.getCharacteristics();
      const picked = pickWritableCharacteristic(chars);
      if (picked) {
        return {
          characteristic: picked,
          channelLabel: `${shortUuid(service.uuid)}/${shortUuid(picked.uuid)}`
        };
      }
    } catch {
      continue;
    }
  }

  try {
    const services = await server.getPrimaryServices();
    for (const s of services) {
      if (SKIP_GATT_SERVICES.has(s.uuid?.toLowerCase())) continue;
      try {
        const chars = await s.getCharacteristics();
        const picked = pickWritableCharacteristic(chars);
        if (picked) {
          return {
            characteristic: picked,
            channelLabel: `${shortUuid(s.uuid)}/${shortUuid(picked.uuid)}`
          };
        }
      } catch {
        continue;
      }
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Write ESC/POS bytes in universal 20-byte BLE MTU chunks so packets are never silently dropped
 */
async function sendBufferToBleChar(characteristic, buffer, timeoutMessage) {
  const maxAttrSize = characteristic.maxWriteWithoutResponseSize;
  const CHUNK_SIZE = maxAttrSize && maxAttrSize >= 20 ? Math.min(maxAttrSize, 20) : 20;

  await withBleTimeout(
    (async () => {
      for (let i = 0; i < buffer.length; i += CHUNK_SIZE) {
        const chunk = buffer.slice(i, i + CHUNK_SIZE);
        if (characteristic.properties.writeWithoutResponse) {
          await characteristic.writeValueWithoutResponse(chunk);
        } else if (characteristic.writeValueWithResponse) {
          await characteristic.writeValueWithResponse(chunk);
        } else {
          await characteristic.writeValue(chunk);
        }
        await new Promise(res => setTimeout(res, 25));
      }
    })(),
    25000,
    timeoutMessage
  );
}

function uint8ToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function getAndroidNativePrinterBridge() {
  if (typeof window === 'undefined') return null;
  const bridge = window.MyfoodcartAndroidPrinter;
  return bridge && typeof bridge.printEscPosBase64 === 'function' ? bridge : null;
}

const androidPrinterPendingCallbacks = new Map();
let androidPrinterReqSeq = 0;

if (typeof window !== 'undefined' && !window.__myfoodcartAndroidPrinterCallback) {
  window.__myfoodcartAndroidPrinterCallback = (requestId, ok, result, errorMsg) => {
    const entry = androidPrinterPendingCallbacks.get(String(requestId));
    if (!entry) return;
    androidPrinterPendingCallbacks.delete(String(requestId));
    clearTimeout(entry.timer);
    if (ok) {
      entry.resolve(result);
    } else {
      const err = new Error(errorMsg || 'Bluetooth printer action failed.');
      if (String(errorMsg || '').toLowerCase().includes('cancelled')) {
        err.name = 'NotFoundError';
      }
      entry.reject(err);
    }
  };
}

function invokeAndroidPrinterBridge(fnName, arg = null, timeoutMs = 25000) {
  const bridge = getAndroidNativePrinterBridge();
  if (!bridge) {
    return Promise.reject(new Error('Native Android printer bridge unavailable.'));
  }
  const requestId = `apk-bt-${++androidPrinterReqSeq}-${Date.now()}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      androidPrinterPendingCallbacks.delete(requestId);
      reject(new Error('Bluetooth printer request timed out.'));
    }, timeoutMs);
    androidPrinterPendingCallbacks.set(requestId, { resolve, reject, timer });
    try {
      if (arg !== null && arg !== undefined) {
        bridge[fnName](requestId, arg);
      } else {
        bridge[fnName](requestId);
      }
    } catch (err) {
      androidPrinterPendingCallbacks.delete(requestId);
      clearTimeout(timer);
      reject(err);
    }
  });
}

async function sendBufferViaAndroidBridge(buffer, onStatusUpdate = () => {}) {
  onStatusUpdate('Printing via Android Bluetooth...');
  const base64 = uint8ToBase64(buffer);
  const msg = await invokeAndroidPrinterBridge('printEscPosBase64', base64, 30000);
  const doneMsg = typeof msg === 'string' && msg ? msg : 'Printed via Android Bluetooth!';
  onStatusUpdate(doneMsg);
  return doneMsg;
}

/**
 * Send any ESC/POS binary buffer via Web Bluetooth (reusing live/remembered BLE connection when active)
 */
async function sendBufferViaWebBluetooth(buffer, onStatusUpdate = () => {}) {
  if (getAndroidNativePrinterBridge()) {
    return sendBufferViaAndroidBridge(buffer, onStatusUpdate);
  }
  if (!navigator.bluetooth) {
    throw new Error('Web Bluetooth is not supported in this browser. Please use Google Chrome.');
  }

  if (!isPersistentBleConnected()) {
    await reconnectSavedBlePrinter();
  }

  // If Auto-Print / saved BLE is connected, reuse the live GATT channel cleanly
  if (isPersistentBleConnected()) {
    const label = `${persistentBleDevice?.name || 'Printer'} (${persistentBleChannel || 'BLE'})`;
    onStatusUpdate(`Printing to ${label}...`);
    await writeToPersistentBle(buffer);
    const doneMsg = `Sent to ${label}`;
    onStatusUpdate(doneMsg);
    return doneMsg;
  }

  onStatusUpdate('Searching for Bluetooth printer...');

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: PRINTER_SERVICES
  });

  onStatusUpdate(`Connecting to ${device.name || 'Printer'}...`);

  const server = await withBleTimeout(
    device.gatt.connect(),
    10000,
    'Bluetooth printer connection timed out. Please turn printer OFF/ON and try again.'
  );

  onStatusUpdate('Discovering printer channel...');
  const found = await findBlePrintCharacteristic(server);

  if (!found) {
    device.gatt.disconnect();
    throw new Error('No writable BLE print channel found on this printer.');
  }

  saveRememberedBlePrinter(device);
  const label = `${device.name || 'Printer'} (${found.channelLabel})`;
  onStatusUpdate(`Printing to ${label}...`);

  await sendBufferToBleChar(
    found.characteristic,
    buffer,
    'Sending print data timed out. Please reconnect Bluetooth printer.'
  );

  const doneMsg = `Sent to ${label}`;
  onStatusUpdate(doneMsg);
  setTimeout(() => {
    if (device.gatt.connected) {
      device.gatt.disconnect();
    }
  }, 1000);

  return doneMsg;
}

/**
 * Print directly via Web Bluetooth (Google Chrome / Edge)
 */
export async function printViaWebBluetooth(order, restaurant, onStatusUpdate = () => {}) {
  const buffer = await buildEscPosBufferWithLogo(order, restaurant, { rasterFormat: 'gs-l' });
  return sendBufferViaWebBluetooth(buffer, onStatusUpdate);
}

/**
 * Automatically print a freshly billed order using the best available thermal printer channel
 * (Reuses live persistent BLE, silently reconnects remembered BLE, Desktop Web Serial, or connects persistent BLE once cleanly)
 */
export async function printOrderAutomatically(order, restaurant, onStatusUpdate = () => {}, options = {}) {
  const scope = getOrderPrinterScope(order);

  if (getAndroidNativePrinterBridge()) {
    const buffer = await buildEscPosBufferWithLogo(order, restaurant, { rasterFormat: 'gs-l' });
    return sendBufferViaAndroidBridge(buffer, onStatusUpdate);
  }
  if (isWindowsDesktopApp() && !isPersistentBleConnected() && !options?.forceSelectSerial) {
    return printViaWindowsUsb(order, restaurant, onStatusUpdate);
  }
  if (isPersistentUsbConnected(scope)) {
    return printViaWebUsb(order, restaurant, onStatusUpdate);
  }
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const hasSerial = typeof navigator !== 'undefined' && Boolean(navigator.serial);
  const hasBluetooth = typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);

  if (!isPersistentBleConnected() && !isAndroid) {
    const bridge = await checkWindowsBridgeHealth(900);
    const savedLanIp = getSavedEpsonLanIp(restaurant?.id, scope);
    if (bridge?.ok && (bridge?.printer || savedLanIp)) {
      return printViaWindowsBridge(
        order,
        restaurant,
        onStatusUpdate,
        bridge.printer || getSavedWindowsPrinter(restaurant?.id, scope),
        savedLanIp
      );
    }
  }
  if (!isPersistentBleConnected() && !isAndroid && hasSerial && options?.forceSelectSerial) {
    await printViaWebSerial(order, restaurant, onStatusUpdate, true);
    return 'Printed via Serial Printer!';
  }
  if (!isPersistentBleConnected() && !isAndroid && !hasBluetooth && !hasSerial) {
    return printViaSystemDialog(order, restaurant, onStatusUpdate);
  }
  if (!isPersistentBleConnected() && !isAndroid && hasSerial) {
    await printViaWebSerial(order, restaurant, onStatusUpdate, Boolean(options?.forceSelectSerial));
    return 'Printed via Serial Printer!';
  }
  if (!isPersistentBleConnected() && hasBluetooth) {
    onStatusUpdate('Reconnecting Bluetooth printer...');
    const reconnectedLabel = await reconnectSavedBlePrinter();
    if (reconnectedLabel) {
      onStatusUpdate(`Reconnected ${reconnectedLabel}, printing...`);
    } else {
      onStatusUpdate('Select Bluetooth printer to print...');
      const label = await connectPersistentBlePrinter();
      onStatusUpdate(`Connected ${label}, printing...`);
    }
  }
  return printViaWebBluetooth(order, restaurant, onStatusUpdate);
}

/**
 * Print filtered Business Sales History report to the 58mm thermal printer (BLE on Android/active BLE, Serial on Desktop)
 */
export async function printBusinessReportToThermalPrinter(reportData, onStatusUpdate = () => {}) {
  const buffer = buildBusinessReportEscPosBuffer(reportData);
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  if (isPersistentBleConnected() || isAndroid || !navigator.serial) {
    return sendBufferViaWebBluetooth(buffer, onStatusUpdate);
  }
  await sendBufferViaWebSerial(buffer, onStatusUpdate);
  return 'Business report printed to Seznik Veer!';
}

/**
 * Trigger RawBT Mobile App on Android via URL Scheme
 * (Perfect fallback for Bluetooth Classic / SPP mode on Android)
 */
export function printViaRawBT(order, restaurant) {
  const plainText = generatePlainTextReceipt(order, restaurant);
  // Base64 encode for RawBT protocol
  const base64Data = btoa(unescape(encodeURIComponent(plainText)));
  const rawbtUrl = `rawbt:data:text/plain;base64,${base64Data}`;
  window.location.href = rawbtUrl;
}

// ============================================================================
// AUTOMATIC BILL PRINTING ENGINE (ANDROID RAWBT WS / BLE / DESKTOP SERIAL)
// ============================================================================

// Persistent BLE & Serial handles for zero-click Automatic Bill Printing
const SAVED_BLE_PRINTER_KEY = 'coc_saved_ble_printer_v1';
let persistentBleDevice = null;
let persistentBleChar = null;
let persistentBleChannel = '';
let persistentBleDisconnectCb = () => {};
let persistentSerialPort = null;
let bleWriteMutex = Promise.resolve();

function saveRememberedBlePrinter(device) {
  if (typeof window === 'undefined' || !device) return;
  try {
    localStorage.setItem(SAVED_BLE_PRINTER_KEY, JSON.stringify({
      id: device.id || '',
      name: device.name || ''
    }));
  } catch {
    // Ignore storage issues
  }
}

function getRememberedBlePrinter() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SAVED_BLE_PRINTER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function attachAndDiscoverBleDevice(device, onDisconnect = () => {}, timeoutMs = 10000) {
  const server = await withBleTimeout(
    device.gatt.connect(),
    timeoutMs,
    'Bluetooth printer connection timed out. Please turn printer OFF/ON and try again.'
  );

  const found = await findBlePrintCharacteristic(server);
  if (!found) {
    device.gatt.disconnect();
    throw new Error('No writable Bluetooth channel found. Try RawBT mode for Bluetooth Classic printers.');
  }

  persistentBleDisconnectCb = onDisconnect;
  if (!device._cocDisconnectBound) {
    device._cocDisconnectBound = true;
    device.addEventListener('gattserverdisconnected', () => {
      persistentBleChar = null;
      persistentBleDevice = null;
      persistentBleChannel = '';
      persistentBleDisconnectCb();
    });
  }

  persistentBleDevice = device;
  persistentBleChar = found.characteristic;
  persistentBleChannel = found.channelLabel;
  saveRememberedBlePrinter(device);
  return `${device.name || 'Bluetooth Printer'} (${found.channelLabel})`;
}

/**
 * Send raw ESC/POS bytes to RawBT local WebSocket server (Android: ws://127.0.0.1:40213/)
 */
export function sendEscPosViaRawBtWebSocket(buffer, wsUrl = 'ws://127.0.0.1:40213/') {
  return new Promise((resolve, reject) => {
    let settled = false;
    const socket = new WebSocket(wsUrl);
    socket.binaryType = 'arraybuffer';

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { socket.close(); } catch { /* ignore */ }
        reject(new Error('RawBT WebSocket timed out. Make sure Server for RawBT is running on port 40213.'));
      }
    }, 4500);

    socket.onopen = () => {
      try {
        socket.send(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
        setTimeout(() => {
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            try { socket.close(); } catch { /* ignore */ }
            resolve(true);
          }
        }, 350);
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(err);
        }
      }
    };

    socket.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(new Error('Could not reach RawBT WebSocket (ws://127.0.0.1:40213). Turn ON Server for RawBT.'));
      }
    };
  });
}

/**
 * Silently reconnect a previously permitted BLE printer after page reload (when browser supports getDevices)
 */
export async function reconnectSavedBlePrinter(onDisconnect = () => {}) {
  const androidBridge = getAndroidNativePrinterBridge();
  if (androidBridge) {
    try {
      const label = await invokeAndroidPrinterBridge('reconnectSavedPrinter', null, 8000);
      return label || null;
    } catch {
      return null;
    }
  }
  if (isPersistentBleConnected()) {
    persistentBleDisconnectCb = onDisconnect;
    return `${persistentBleDevice?.name || 'Bluetooth Printer'} (${persistentBleChannel || 'BLE'})`;
  }
  if (typeof navigator === 'undefined' || !navigator.bluetooth || typeof navigator.bluetooth.getDevices !== 'function') {
    return null;
  }

  try {
    const devices = await navigator.bluetooth.getDevices();
    if (!devices || devices.length === 0) return null;

    const saved = getRememberedBlePrinter();
    const matched = (saved?.id && devices.find(d => d.id === saved.id)) ||
      (saved?.name && devices.find(d => d.name === saved.name)) ||
      devices[0];

    if (!matched) return null;
    return await attachAndDiscoverBleDevice(matched, onDisconnect, 4500);
  } catch {
    return null;
  }
}

/**
 * Connect and hold a persistent Bluetooth BLE printer for silent Auto-Print Bill on Android/Desktop Chrome
 */
export async function connectPersistentBlePrinter(onDisconnect = () => {}) {
  if (getAndroidNativePrinterBridge()) {
    return invokeAndroidPrinterBridge('pickAndConnectPrinter', null, 45000);
  }
  if (!navigator.bluetooth) {
    throw new Error('Web Bluetooth is not supported in this browser. Use RawBT mode on Android.');
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: PRINTER_SERVICES
  });

  return attachAndDiscoverBleDevice(device, onDisconnect, 10000);
}

export function disconnectPersistentBlePrinter() {
  const androidBridge = getAndroidNativePrinterBridge();
  if (androidBridge && typeof androidBridge.disconnectPrinter === 'function') {
    try {
      androidBridge.disconnectPrinter();
    } catch {
      // ignore
    }
  }
  try {
    if (persistentBleDevice?.gatt?.connected) {
      persistentBleDevice.gatt.disconnect();
    }
  } catch {
    // ignore
  }
  persistentBleDevice = null;
  persistentBleChar = null;
  persistentBleChannel = '';
}

export function isPersistentBleConnected() {
  const androidBridge = getAndroidNativePrinterBridge();
  if (androidBridge && typeof androidBridge.isConnected === 'function') {
    try {
      return Boolean(androidBridge.isConnected());
    } catch {
      return false;
    }
  }
  return Boolean(persistentBleDevice?.gatt?.connected && persistentBleChar);
}

/**
 * Write ESC/POS buffer to already-connected persistent BLE characteristic (serialized via mutex)
 */
async function writeToPersistentBle(buffer) {
  const runWrite = async () => {
    if (getAndroidNativePrinterBridge()) {
      await sendBufferViaAndroidBridge(buffer);
      return;
    }
    if (!isPersistentBleConnected()) {
      throw new Error('Bluetooth printer disconnected. Reconnect Auto-Print Bill.');
    }
    await sendBufferToBleChar(
      persistentBleChar,
      buffer,
      'Bluetooth print timed out. Please reconnect Auto-Print BLE.'
    );
  };

  const next = bleWriteMutex.then(runWrite, runWrite);
  bleWriteMutex = next.catch(() => {});
  return next;
}

/**
 * Connect and hold a Web Serial port (for Desktop/Mac Chrome)
 */
export async function connectPersistentSerialPrinter() {
  if (!navigator.serial) {
    throw new Error('Web Serial is not supported on this device.');
  }
  let port = persistentSerialPort;
  if (!port) {
    const ports = await navigator.serial.getPorts();
    port = ports?.[0] || (await navigator.serial.requestPort());
  }
  persistentSerialPort = port;
  return true;
}

async function writeBufferToSerial(buffer) {
  return runSerialExclusive(async () => {
    if (!persistentSerialPort) {
      await connectPersistentSerialPrinter();
    }
    const port = persistentSerialPort;
    try {
      await openSerialWithFallback(port);
      try {
        await withBleTimeout(
          port.setSignals({ dataTerminalReady: true, requestToSend: true }),
          1500,
          'Signal set skipped'
        );
      } catch { /* ignore */ }
      await writeSerialBufferSafely(port, buffer);
      await new Promise(res => setTimeout(res, 900));
    } catch (err) {
      persistentSerialPort = null;
      throw err;
    } finally {
      try {
        await withBleTimeout(port.close(), 2500, 'Port close timed out');
      } catch { /* ignore */ }
    }
  });
}

/**
 * Print full Customer Bill silently using active Auto-Print mode ('rawbt-ws' | 'ble' | 'serial')
 */
export async function printBillAuto(order, restaurant, mode = 'rawbt-ws') {
  const buffer = await buildEscPosBufferWithLogo(order, restaurant, { rasterFormat: 'gs-l' });
  if (mode === 'rawbt-ws') {
    return sendEscPosViaRawBtWebSocket(buffer);
  }
  if (mode === 'ble') {
    return writeToPersistentBle(buffer);
  }
  if (mode === 'serial') {
    return writeBufferToSerial(buffer);
  }
  throw new Error('Unknown Auto-Print mode');
}

// ============================================================================
// EPSON / POS WEBUSb (CHROME MAC / WINDOWS / ANDROID) + OS SYSTEM THERMAL PRINT
// ============================================================================

const SAVED_USB_PRINTER_KEYS = {
  counter: 'coc_saved_usb_printer_v1',
  delivery: 'coc_saved_delivery_usb_printer_v1'
};
const EPSON_USB_VENDOR_ID = 0x04b8;
const usbSlots = {
  counter: { device: null, label: '' },
  delivery: { device: null, label: '' }
};

function getUsbSlot(scope = 'counter') {
  return scope === 'delivery' ? usbSlots.delivery : usbSlots.counter;
}

export function isWebUsbSupported() {
  return typeof navigator !== 'undefined' && Boolean(navigator.usb);
}

export function isPersistentUsbConnected(scope = 'counter') {
  const slot = getUsbSlot(scope);
  if (slot.device && slot.device.opened) return true;
  if (scope === 'delivery') {
    const counterSlot = getUsbSlot('counter');
    return Boolean(counterSlot.device && counterSlot.device.opened);
  }
  return false;
}

export function getPersistentUsbLabel(scope = 'counter') {
  const slot = getUsbSlot(scope);
  if (slot.device && slot.device.opened) {
    return slot.label || slot.device.productName || (scope === 'delivery' ? 'Delivery USB' : 'EPSON Thermal');
  }
  if (scope === 'delivery') {
    const counterSlot = getUsbSlot('counter');
    if (counterSlot.device && counterSlot.device.opened) {
      return counterSlot.label || counterSlot.device.productName || 'EPSON Thermal (Counter)';
    }
  }
  return slot.label || (slot.device?.productName || (scope === 'delivery' ? 'Delivery USB' : 'EPSON Thermal'));
}

function getSavedUsbMeta(scope = 'counter') {
  if (typeof window === 'undefined') return null;
  try {
    const key = scope === 'delivery' ? SAVED_USB_PRINTER_KEYS.delivery : SAVED_USB_PRINTER_KEYS.counter;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function findUsbBulkOutEndpoint(device) {
  const configs = device?.configuration?.interfaces || [];
  for (const iface of configs) {
    const alternates = iface.alternates || [];
    for (const alt of alternates) {
      const outEp = (alt.endpoints || []).find(ep => ep.direction === 'out' && ep.type === 'bulk');
      if (outEp) {
        return {
          interfaceNumber: iface.interfaceNumber,
          alternateSetting: alt.alternateSetting,
          endpointNumber: outEp.endpointNumber
        };
      }
    }
  }
  return null;
}

async function openUsbPrinterDevice(device, scope = 'counter') {
  if (!device) throw new Error('No USB printer device selected.');
  if (!device.opened) {
    await device.open();
  }
  if (!device.configuration && Array.isArray(device.configurations) && device.configurations.length > 0) {
    await device.selectConfiguration(device.configurations[0].configurationValue);
  }
  const ep = findUsbBulkOutEndpoint(device);
  if (!ep) {
    throw new Error('No USB bulk OUT endpoint found on this printer.');
  }
  await device.claimInterface(ep.interfaceNumber);
  if (ep.alternateSetting) {
    await device.selectAlternateInterface(ep.interfaceNumber, ep.alternateSetting);
  }
  const slot = getUsbSlot(scope);
  slot.device = device;
  slot.label =
    device.productName ||
    device.manufacturerName ||
    (device.vendorId === EPSON_USB_VENDOR_ID ? 'EPSON Thermal' : 'USB Thermal');

  if (typeof window !== 'undefined') {
    try {
      const key = scope === 'delivery' ? SAVED_USB_PRINTER_KEYS.delivery : SAVED_USB_PRINTER_KEYS.counter;
      localStorage.setItem(key, JSON.stringify({
        vendorId: device.vendorId,
        productId: device.productId,
        serialNumber: device.serialNumber || '',
        label: slot.label
      }));
    } catch {
      // Ignore storage error
    }
  }

  return { device, ep, label: slot.label };
}

export async function connectPersistentUsbPrinter(scope = 'counter') {
  if (!isWebUsbSupported()) {
    throw new Error('WebUSB is not supported in this browser. Use Chrome/Edge or the Windows Desktop App.');
  }
  const device = await navigator.usb.requestDevice({
    filters: [
      { vendorId: EPSON_USB_VENDOR_ID }, // EPSON TM-series thermal printers
      { classCode: 7 } // Generic USB Printer Class
    ]
  });
  const { label } = await openUsbPrinterDevice(device, scope);
  return label;
}

export async function reconnectSavedUsbPrinter(scope = 'counter') {
  if (!isWebUsbSupported() || typeof navigator.usb.getDevices !== 'function') return '';
  if (isPersistentUsbConnected(scope)) return getPersistentUsbLabel(scope);
  const saved = getSavedUsbMeta(scope);
  if (scope === 'delivery' && !saved) return '';
  const devices = await navigator.usb.getDevices();
  if (!Array.isArray(devices) || devices.length === 0) return '';

  const match =
    devices.find(d => saved && d.vendorId === saved.vendorId && d.productId === saved.productId) ||
    (scope === 'counter' ? (devices.find(d => d.vendorId === EPSON_USB_VENDOR_ID) || devices[0]) : null);
  if (!match) return '';

  try {
    const { label } = await openUsbPrinterDevice(match, scope);
    return label;
  } catch {
    return '';
  }
}

export function disconnectPersistentUsbPrinter(scope = 'counter') {
  const slot = getUsbSlot(scope);
  if (slot.device) {
    try {
      slot.device.close().catch(() => {});
    } catch {
      // Ignore close error
    }
  }
  slot.device = null;
  slot.label = '';
  if (typeof window !== 'undefined') {
    try {
      const key = scope === 'delivery' ? SAVED_USB_PRINTER_KEYS.delivery : SAVED_USB_PRINTER_KEYS.counter;
      localStorage.removeItem(key);
    } catch {
      // Ignore storage error
    }
  }
}

export async function printViaWebUsb(order, restaurant, onStatusUpdate = () => {}) {
  if (!isWebUsbSupported()) {
    throw new Error('WebUSB is not supported on this browser.');
  }

  const scope = getOrderPrinterScope(order);
  const slot = getUsbSlot(scope);
  const counterSlot = scope === 'delivery' ? getUsbSlot('counter') : null;
  let device = (slot.device && slot.device.opened)
    ? slot.device
    : (counterSlot?.device && counterSlot.device.opened ? counterSlot.device : null);
  if (!device || !device.opened) {
    const reconnected =
      (await reconnectSavedUsbPrinter(scope)) ||
      (scope === 'delivery' ? await reconnectSavedUsbPrinter('counter') : '');
    if (reconnected) {
      device = (slot.device && slot.device.opened) ? slot.device : counterSlot?.device;
    }
    if (!device || !device.opened) {
      onStatusUpdate(scope === 'delivery' ? 'Select thermal USB printer...' : 'Select EPSON USB printer...');
      await connectPersistentUsbPrinter(scope);
      device = slot.device;
    }
  }

  const ep = findUsbBulkOutEndpoint(device);
  if (!ep) {
    throw new Error('Could not access USB print endpoint.');
  }

  const label = getPersistentUsbLabel(scope);
  onStatusUpdate(`Printing to ${label}...`);
  const buffer = await buildEscPosBufferWithLogo(order, restaurant, { rasterFormat: 'gs-l' });

  const CHUNK_SIZE = 4096;
  for (let offset = 0; offset < buffer.length; offset += CHUNK_SIZE) {
    const chunk = buffer.slice(offset, offset + CHUNK_SIZE);
    const result = await device.transferOut(ep.endpointNumber, chunk);
    if (result?.status && result.status !== 'ok') {
      throw new Error(`USB transfer error: ${result.status}`);
    }
  }

  const doneMsg = `Printed to ${label}!`;
  onStatusUpdate(doneMsg);
  return doneMsg;
}

const WINDOWS_BRIDGE_URL = 'http://127.0.0.1:9191';

export async function checkWindowsBridgeHealth(timeoutMs = 350) {
  if (typeof fetch === 'undefined' || typeof AbortController === 'undefined') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${WINDOWS_BRIDGE_URL}/health`, {
      method: 'GET',
      signal: controller.signal
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function scanWindowsBridgeLanPrinters() {
  if (isWindowsDesktopApp() && typeof window.MyfoodcartWindowsPrinter?.scanLanPrinters === 'function') {
    const ips = await window.MyfoodcartWindowsPrinter.scanLanPrinters();
    return Array.isArray(ips) ? ips : [];
  }
  const res = await fetch(`${WINDOWS_BRIDGE_URL}/scan`, { method: 'GET' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Could not scan LAN printers.');
  }
  return Array.isArray(data.ips) ? data.ips : [];
}

export async function testWindowsBridgeLanIp(ip) {
  const clean = String(ip || '').trim();
  if (!clean) return false;
  if (isWindowsDesktopApp() && typeof window.MyfoodcartWindowsPrinter?.testLanPrinterIp === 'function') {
    return Boolean(await window.MyfoodcartWindowsPrinter.testLanPrinterIp(clean));
  }
  const res = await fetch(`${WINDOWS_BRIDGE_URL}/test-ip?ip=${encodeURIComponent(clean)}`, { method: 'GET' });
  const data = await res.json().catch(() => ({}));
  return Boolean(data?.ok);
}

export async function printViaWindowsBridge(
  order,
  restaurant,
  onStatusUpdate = () => {},
  printerName = '',
  printerIp = ''
) {
  const scope = getOrderPrinterScope(order);
  const activeWidth = getPrinterPaperWidth(restaurant?.id, scope);
  const resolvedIp = String(printerIp || getSavedEpsonLanIp(restaurant?.id, scope) || '').trim();
  const resolvedPrinter =
    printerName || getSavedWindowsPrinter(restaurant?.id, scope) || 'EPSON';
  const targetLabel = resolvedIp ? `LAN ${resolvedIp}` : resolvedPrinter;
  onStatusUpdate(`Sending (${activeWidth}) silently to ${targetLabel}...`);

  const rasterFormat = getLanRasterMode(restaurant?.id, scope);
  const buffer = await buildEscPosBufferWithLogo(order, restaurant, { rasterFormat });

  if (isWindowsDesktopApp() && typeof window.MyfoodcartWindowsPrinter?.printRawEscPosIp === 'function') {
    if (!resolvedIp) {
      throw new Error('Enter your LAN Printer IP or click Scan LAN first.');
    }
    await window.MyfoodcartWindowsPrinter.printRawEscPosIp({
      ip: resolvedIp,
      escposBase64: uint8ToBase64(buffer)
    });
    const doneMsg = `Printed (${activeWidth}) silently to LAN ${resolvedIp}!`;
    onStatusUpdate(doneMsg);
    return doneMsg;
  }

  const res = await fetch(`${WINDOWS_BRIDGE_URL}/print`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      printerName: resolvedPrinter,
      printerIp: resolvedIp,
      escposBase64: uint8ToBase64(buffer),
      docName: `Bill #${order?.id || ''}`
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `Windows bridge error (${res.status}) printing to ${targetLabel}`);
  }
  const doneMsg = `Printed silently to ${data.printer || targetLabel}!`;
  onStatusUpdate(doneMsg);
  return doneMsg;
}

/**
 * Print cleanly via Chrome/OS System Print Dialog (select installed printer in macOS/Windows Printers).
 */
export async function printViaSystemDialog(order, restaurant, onStatusUpdate = () => {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    throw new Error('System print is only available in the browser.');
  }
  const scope = getOrderPrinterScope(order);
  const dualDelivery = shouldPrintDualDeliverySlips(order, restaurant);
  const paperWidth = getPrinterPaperWidth(restaurant?.id, scope);
  onStatusUpdate(
    dualDelivery
      ? `Preparing ${paperWidth} Customer Bill + Hotel KOT for System Print...`
      : scope === 'delivery'
      ? `Preparing ${paperWidth} delivery slip for System Print...`
      : `Preparing ${paperWidth} slip for System Print (EPSON)...`
  );
  let html;
  if (dualDelivery) {
    const billInner = await buildWindowsThermalReceiptInnerHtml(order, restaurant, paperWidth);
    const kotInner = buildWindowsDeliveryKotInnerHtml(order, restaurant);
    html = buildThermalHtmlShell(`${billInner}<div class="slip-page-break"></div>${kotInner}`, paperWidth);
  } else {
    html = await buildWindowsThermalReceiptHtml(order, restaurant, paperWidth);
  }

  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const cleanup = () => {
      setTimeout(() => {
        iframe.remove();
      }, 1500);
    };

    try {
      const doc = iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        cleanup();
        reject(new Error('Could not open print frame.'));
        return;
      }
      doc.open();
      doc.write(html);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
          onStatusUpdate('Sent to System Printer (EPSON)!');
          cleanup();
          resolve('Sent to System Printer!');
        } catch (err) {
          cleanup();
          reject(err);
        }
      }, 280);
    } catch (err) {
      cleanup();
      reject(err);
    }
  });
}

