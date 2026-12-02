/**
 * Thermal Printer Service for The Court Of Cravings
 * Optimized for 58mm (2-inch, 32 characters per line) Bluetooth ESC/POS printers like SEZNIK Veer.
 */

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

/**
 * Generate human-readable plain text receipt (for RawBT intent or preview)
 */
export function generatePlainTextReceipt(order, restaurant) {
  const branchName = restaurant?.branchName || '';
  const restName = restaurant?.name || 'THE COURT OF CRAVINGS';
  const addressLine = restaurant?.address ? String(restaurant.address).trim() : '';
  const phoneLine = restaurant?.phone ? `Ph: ${String(restaurant.phone).trim()}` : '';
  const gstinLine = restaurant?.gstin ? `GSTIN: ${String(restaurant.gstin).trim()}` : '';
  const { dateOnly, timeOnly } = formatReceiptDateTime(order.createdAt);

  const lines = [
    '================================',
    `     ${restName.toUpperCase()}     `,
    ...(branchName ? [`      ${branchName}      `] : []),
    ...(addressLine ? [addressLine] : []),
    ...(phoneLine ? [phoneLine] : []),
    ...(gstinLine ? [gstinLine] : []),
    '    100% Pure Vegetarian Cafe   ',
    '================================',
    formatTwoColumns(`Token: #${order.id}`, order.orderType === 'hd' ? 'COC HD' : `Table ${order.tableNo || 'N/A'}`),
    formatTwoColumns(`Date: ${dateOnly}`, timeOnly),
    '--------------------------------',
    `${'Item'.padEnd(20)} ${'Qty'.padStart(3)} ${'Total'.padStart(7)}`,
    '--------------------------------',
  ];

  (order.items || []).forEach(it => {
    const itemTotal = (it.price || 0) * (it.quantity || 1);
    lines.push(formatItemRow(it.name, it.quantity || 1, itemTotal, 32, '₹'));
  });

  lines.push('--------------------------------');
  lines.push(formatTwoColumns('Subtotal:', `₹${order.totalAmount || 0}`));
  lines.push(formatTwoColumns('GST / Surcharge:', 'Included'));
  lines.push('--------------------------------');
  lines.push(formatTwoColumns('GRAND TOTAL:', `₹${order.totalAmount || 0}`));
  lines.push('================================');

  if (order.notes) {
    lines.push(`Kitchen Note: ${order.notes}`);
    lines.push('--------------------------------');
  }

  lines.push('   Thank You For Dining With Us!  ');
  lines.push('       Please Visit Again!        ');
  lines.push('\n\n\n'); // Feed lines

  return lines.join('\n');
}

/**
 * Build raw ESC/POS binary command buffer for 58mm thermal printers
 */
export function buildEscPosBuffer(order, restaurant) {
  const encoder = new TextEncoder();
  const branchName = restaurant?.branchName || '';
  const restName = restaurant?.name || 'THE COURT OF CRAVINGS';
  const { dateOnly, timeOnly } = formatReceiptDateTime(order.createdAt);

  const parts = [];

  // ESC @ : Initialize printer
  parts.push(new Uint8Array([0x1b, 0x40]));

  // ESC a 1 : Center align
  parts.push(new Uint8Array([0x1b, 0x61, 0x01]));

  // ESC E 1 + GS ! 0x01 : Bold + Double Height only (keeps full 32 chars so cafe name stays on 1 line)
  parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
  parts.push(new Uint8Array([0x1d, 0x21, 0x01]));
  parts.push(encoder.encode(`${restName}\r\n`));

  // GS ! 0x00 + ESC E 0 : Normal size & normal weight for optional branch, contact, and veg tagline
  parts.push(new Uint8Array([0x1d, 0x21, 0x00]));
  parts.push(new Uint8Array([0x1b, 0x45, 0x00]));
  if (branchName) {
    parts.push(encoder.encode(`${branchName}\r\n`));
  }
  if (restaurant?.address) {
    parts.push(encoder.encode(`${String(restaurant.address).trim()}\r\n`));
  }
  if (restaurant?.phone) {
    parts.push(encoder.encode(`Ph: ${String(restaurant.phone).trim()}\r\n`));
  }
  if (restaurant?.gstin) {
    parts.push(encoder.encode(`GSTIN: ${String(restaurant.gstin).trim()}\r\n`));
  }
  parts.push(encoder.encode('100% Pure Vegetarian\r\n'));

  parts.push(encoder.encode('================================\r\n'));

  // ESC a 0 : Left align
  parts.push(new Uint8Array([0x1b, 0x61, 0x00]));
  const rightOrderTag = order.orderType === 'hd'
    ? 'COC HD'
    : order.orderSource === 'cafe-pos'
    ? 'Counter POS'
    : `Table ${order.tableNo || 'N/A'}`;
  parts.push(encoder.encode(`${formatTwoColumns(`Token: #${order.id}`, rightOrderTag)}\r\n`));
  parts.push(encoder.encode(`${formatTwoColumns(`Date: ${dateOnly}`, timeOnly)}\r\n`));
  if (order.paymentMethod === 'cash' || order.paymentMethod === 'upi') {
    const payLabel = order.paymentMethod === 'upi' ? 'ONLINE (UPI)' : 'CASH';
    parts.push(encoder.encode(`${formatTwoColumns('Payment Mode:', payLabel)}\r\n`));
  }
  parts.push(encoder.encode('--------------------------------\r\n'));

  // ESC E 1 : Bold Table Header in standard Font A (20 / 3 / 7 on 32 chars)
  parts.push(new Uint8Array([0x1b, 0x45, 0x01]));
  parts.push(encoder.encode(`${'Item'.padEnd(20)} ${'Qty'.padStart(3)} ${'Total'.padStart(7)}\r\n`));
  parts.push(new Uint8Array([0x1b, 0x45, 0x00]));
  parts.push(encoder.encode('--------------------------------\r\n'));

  // Item List in standard 32-col Font A with straight Qty and straight "Rs." column
  (order.items || []).forEach(it => {
    const itemTotal = (it.price || 0) * (it.quantity || 1);
    parts.push(encoder.encode(`${formatItemRow(it.name, it.quantity || 1, itemTotal, 32, 'Rs.')}\r\n`));
  });

  parts.push(encoder.encode('--------------------------------\r\n'));
  parts.push(encoder.encode(`${formatTwoColumns('Subtotal:', formatFixedPrice('Rs.', order.totalAmount || 0, 7))}\r\n`));
  parts.push(encoder.encode(`${formatTwoColumns('Taxes / Charges:', 'Included')}\r\n`));
  parts.push(encoder.encode('--------------------------------\r\n'));

  // Grand Total - Double Height & Bold with straight Rs. spacing
  parts.push(new Uint8Array([0x1b, 0x45, 0x01])); // Bold
  parts.push(new Uint8Array([0x1d, 0x21, 0x01])); // Double Height
  parts.push(encoder.encode(`${formatTwoColumns('TOTAL BILL:', formatFixedPrice('Rs.', order.totalAmount || 0, 7))}\r\n`));
  parts.push(new Uint8Array([0x1d, 0x21, 0x00])); // Normal
  parts.push(new Uint8Array([0x1b, 0x45, 0x00])); // Bold OFF

  parts.push(encoder.encode('================================\r\n'));

  if (order.notes) {
    parts.push(encoder.encode(`Kitchen Note: ${order.notes}\r\n`));
    parts.push(encoder.encode('--------------------------------\r\n'));
  }

  // Footer: Center
  parts.push(new Uint8Array([0x1b, 0x61, 0x01]));
  parts.push(encoder.encode('Thank you for dining with us!\r\n'));
  parts.push(encoder.encode('Please visit again\r\n'));

  // Minimal feed (2 lines) so text clears the tear bar without wasting blank paper
  parts.push(new Uint8Array([0x1b, 0x64, 0x02]));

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
  const branchName = restaurant?.branchName || '';
  const restName = restaurant?.name || 'The Court Of Cravings';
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
  parts.push(encoder.encode(`${restName}\r\n`));
  parts.push(new Uint8Array([0x1d, 0x21, 0x00, 0x1b, 0x45, 0x00]));
  if (branchName) {
    parts.push(encoder.encode(`${branchName}\r\n`));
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

/**
 * Send any ESC/POS binary buffer over Web Serial (Desktop Chrome/Edge)
 */
async function sendBufferViaWebSerial(buffer, onStatusUpdate = () => {}, forceSelect = false) {
  if (!navigator.serial) {
    throw new Error('Web Serial is not supported in this browser. Please use Google Chrome.');
  }

  let port = activeSerialPort;

  // 1. If no active port or user requested re-select
  if (!port || forceSelect) {
    if (!forceSelect) {
      try {
        const authorizedPorts = await navigator.serial.getPorts();
        if (authorizedPorts && authorizedPorts.length > 0) {
          port = authorizedPorts[0];
        }
      } catch {
        // fallback
      }
    }

    if (!port) {
      onStatusUpdate('Click Seznik-Veer_3689 and click Connect...');
      port = await navigator.serial.requestPort();
    }
  }

  onStatusUpdate('Connecting at 460800 baud...');

  if (port.readable || port.writable) {
    try {
      await port.close();
    } catch {
      // ignore
    }
  }

  // Open port at exact Seznik hardware baud rate: 460800
  try {
    await port.open({ baudRate: 460800 });
  } catch (openErr) {
    const msg = openErr?.message || '';
    if (!msg.includes('already open') && !msg.includes('is open')) {
      try {
        await port.open({ baudRate: 115200 });
      } catch {
        try {
          await port.open({ baudRate: 9600 });
        } catch {
          throw openErr;
        }
      }
    }
  }

  try {
    await port.setSignals({ dataTerminalReady: true, requestToSend: true });
  } catch (sigErr) {
    console.warn('Signal set skipped:', sigErr);
  }

  activeSerialPort = port;

  onStatusUpdate('Printing to Seznik Veer...');
  const writer = port.writable.getWriter();
  await writer.write(buffer);
  await writer.close();

  // Allow Bluetooth RFCOMM radio buffer to fully transmit over the air
  await new Promise(res => setTimeout(res, 1200));

  try {
    await port.close();
  } catch (closeErr) {
    console.warn('Port close error:', closeErr);
  }
  activeSerialPort = null;

  onStatusUpdate('Print complete!');
  return true;
}

/**
 * Print via Web Serial API (Chrome/Edge on Mac, Windows, Linux)
 */
export async function printViaWebSerial(order, restaurant, onStatusUpdate = () => {}, forceSelect = false) {
  const buffer = buildEscPosBuffer(order, restaurant);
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
  const buffer = buildEscPosBuffer(order, restaurant);
  return sendBufferViaWebBluetooth(buffer, onStatusUpdate);
}

/**
 * Automatically print a freshly billed order using the best available thermal printer channel
 * (Reuses live persistent BLE, silently reconnects remembered BLE, Desktop Web Serial, or connects persistent BLE once cleanly)
 */
export async function printOrderAutomatically(order, restaurant, onStatusUpdate = () => {}) {
  if (getAndroidNativePrinterBridge()) {
    const buffer = buildEscPosBuffer(order, restaurant);
    return sendBufferViaAndroidBridge(buffer, onStatusUpdate);
  }
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  if (!isPersistentBleConnected() && !isAndroid && typeof navigator !== 'undefined' && navigator.serial) {
    await printViaWebSerial(order, restaurant, onStatusUpdate);
    return 'Printed via Serial Printer!';
  }
  if (!isPersistentBleConnected() && typeof navigator !== 'undefined' && navigator.bluetooth) {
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
  if (!persistentSerialPort) {
    await connectPersistentSerialPrinter();
  }
  const port = persistentSerialPort;
  if (port.readable || port.writable) {
    try { await port.close(); } catch { /* ignore */ }
  }
  try {
    await port.open({ baudRate: 460800 });
  } catch (openErr) {
    const msg = openErr?.message || '';
    if (!msg.includes('already open') && !msg.includes('is open')) {
      try {
        await port.open({ baudRate: 115200 });
      } catch {
        await port.open({ baudRate: 9600 });
      }
    }
  }
  try {
    await port.setSignals({ dataTerminalReady: true, requestToSend: true });
  } catch { /* ignore */ }
  const writer = port.writable.getWriter();
  await writer.write(buffer);
  await writer.close();
  await new Promise(res => setTimeout(res, 900));
  try { await port.close(); } catch { /* ignore */ }
}

/**
 * Print full Customer Bill silently using active Auto-Print mode ('rawbt-ws' | 'ble' | 'serial')
 */
export async function printBillAuto(order, restaurant, mode = 'rawbt-ws') {
  const buffer = buildEscPosBuffer(order, restaurant);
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

