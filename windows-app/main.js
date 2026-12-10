const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const { app, BrowserWindow, Menu, shell, ipcMain, net: electronNet } = require('electron');

const flavors = require('./app-flavors.json');

function loadFlavorConfig() {
  const packagedFlavorPath = path.join(__dirname, 'flavor.json');
  try {
    if (fs.existsSync(packagedFlavorPath)) {
      return JSON.parse(fs.readFileSync(packagedFlavorPath, 'utf8'));
    }
  } catch {
    // fallback below
  }
  const envKey = String(process.env.MYSURU_APP_FLAVOR || 'cashier').toLowerCase();
  return flavors[envKey] || flavors.cashier;
}

const ACTIVE_FLAVOR = loadFlavorConfig();
const LIVE_WEB_ORIGIN = 'https://myfoodcart-hub.vercel.app';
const APP_BASE_URL = ACTIVE_FLAVOR.startUrl || `${LIVE_WEB_ORIGIN}/u/mysuru-express/?view=pos`;
const IS_OWNER_FLAVOR = ACTIVE_FLAVOR.flavor === 'owner';
const BUNDLED_WEB_DIR = path.join(__dirname, 'web-dist');
const BUNDLED_INDEX_PATH = path.join(BUNDLED_WEB_DIR, 'index.html');

function getLiveCacheDir() {
  return path.join(app.getPath('userData'), 'live-web-cache');
}

function getLiveCacheIndexPath() {
  return path.join(getLiveCacheDir(), 'index.html');
}

function getLiveCacheMetaPath() {
  return path.join(getLiveCacheDir(), 'meta.json');
}

function getBundledMtimeMs() {
  try {
    return fs.existsSync(BUNDLED_INDEX_PATH) ? fs.statSync(BUNDLED_INDEX_PATH).mtimeMs : 0;
  } catch {
    return 0;
  }
}

function sha256Text(text) {
  return crypto.createHash('sha256').update(String(text || ''), 'utf8').digest('hex');
}

function extractAssetRefsFromHtml(html) {
  const refs = new Set();
  const assetRe = /(?:src|href)=["'](\/(?:assets\/[^"'#?]+|[^"'#?]+\.(?:png|jpg|jpeg|webp|svg|ico|json)))["']/gi;
  let match = assetRe.exec(String(html || ''));
  while (match) {
    const clean = match[1].split('?')[0].split('#')[0];
    if (clean && !clean.startsWith('/api/')) {
      refs.add(clean);
    }
    match = assetRe.exec(String(html || ''));
  }
  return Array.from(refs);
}

function resolveCachedOrBundledFile(relWebPath) {
  const safeRel = path.normalize(relWebPath).replace(/^([.]{2}[/\\])+/, '').replace(/^[/\\]+/, '');
  const liveDir = path.resolve(getLiveCacheDir());
  const liveCandidate = path.resolve(liveDir, safeRel);
  if (liveCandidate.startsWith(liveDir) && fs.existsSync(liveCandidate) && !fs.statSync(liveCandidate).isDirectory()) {
    return liveCandidate;
  }
  const bundledDir = path.resolve(BUNDLED_WEB_DIR);
  const bundledCandidate = path.resolve(bundledDir, safeRel);
  if (bundledCandidate.startsWith(bundledDir) && fs.existsSync(bundledCandidate) && !fs.statSync(bundledCandidate).isDirectory()) {
    return bundledCandidate;
  }
  return '';
}

function hasValidLiveCache() {
  try {
    const liveIdx = getLiveCacheIndexPath();
    if (!fs.existsSync(liveIdx)) return false;
    const metaRaw = fs.existsSync(getLiveCacheMetaPath())
      ? JSON.parse(fs.readFileSync(getLiveCacheMetaPath(), 'utf8'))
      : null;
    if (!metaRaw || Number(metaRaw.bundledMtime || 0) !== getBundledMtimeMs()) {
      try {
        fs.rmSync(getLiveCacheDir(), { recursive: true, force: true });
      } catch {
        // ignore stale cache cleanup error
      }
      return false;
    }
    const html = fs.readFileSync(liveIdx, 'utf8');
    const criticalAssets = extractAssetRefsFromHtml(html).filter((p) => p.startsWith('/assets/'));
    if (criticalAssets.length === 0) return false;
    return criticalAssets.every((assetPath) => {
      const resolved = resolveCachedOrBundledFile(assetPath);
      return Boolean(resolved && fs.statSync(resolved).size > 0);
    });
  } catch {
    return false;
  }
}

function getActiveIndexPath() {
  return hasValidLiveCache() ? getLiveCacheIndexPath() : BUNDLED_INDEX_PATH;
}

let liveSyncPromise = null;

async function downloadLiveAsset(relWebPath, timeoutMs = 6000) {
  const safeRel = path.normalize(relWebPath).replace(/^([.]{2}[/\\])+/, '').replace(/^[/\\]+/, '');
  const liveDir = path.resolve(getLiveCacheDir());
  const destPath = path.resolve(liveDir, safeRel);
  if (!destPath.startsWith(liveDir)) return false;

  const res = await electronNet.fetch(`${LIVE_WEB_ORIGIN}${relWebPath}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) return false;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length === 0) return false;

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tmpPath = `${destPath}.tmp-${Date.now()}`;
  fs.writeFileSync(tmpPath, buf);
  fs.renameSync(tmpPath, destPath);
  return true;
}

async function syncLiveWebBundle(timeoutMs = 2500) {
  if (liveSyncPromise) return liveSyncPromise;
  liveSyncPromise = (async () => {
    try {
      const liveDir = getLiveCacheDir();
      fs.mkdirSync(liveDir, { recursive: true });

      const bundledMtime = getBundledMtimeMs();
      const res = await electronNet.fetch(`${LIVE_WEB_ORIGIN}/`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!res.ok) return { updated: false };
      const ctype = String(res.headers.get('content-type') || '').toLowerCase();
      if (!ctype.includes('text/html')) return { updated: false };

      const html = await res.text();
      if (!html.includes('id="root"') && !html.includes("id='root'")) {
        return { updated: false };
      }

      const refs = extractAssetRefsFromHtml(html);
      const criticalAssets = refs.filter((p) => p.startsWith('/assets/'));
      if (criticalAssets.length === 0) return { updated: false };

      const newHash = sha256Text(html);
      const currentIdxPath = getActiveIndexPath();
      const currentHtml = fs.existsSync(currentIdxPath) ? fs.readFileSync(currentIdxPath, 'utf8') : '';
      if (currentHtml && sha256Text(currentHtml) === newHash) {
        return { updated: false };
      }

      // Download all missing /assets/* bundles first before swapping index.html
      for (const relPath of criticalAssets) {
        if (!resolveCachedOrBundledFile(relPath)) {
          const ok = await downloadLiveAsset(relPath, Math.max(6000, timeoutMs * 2));
          if (!ok) return { updated: false };
        }
      }

      // Download any new static icons/logos best-effort
      for (const relPath of refs) {
        if (!relPath.startsWith('/assets/') && !resolveCachedOrBundledFile(relPath)) {
          await downloadLiveAsset(relPath, 4000).catch(() => false);
        }
      }

      // Verify all critical assets exist before writing live index.html
      const allReady = criticalAssets.every((relPath) => {
        const resolved = resolveCachedOrBundledFile(relPath);
        return Boolean(resolved && fs.statSync(resolved).size > 0);
      });
      if (!allReady) return { updated: false };

      const liveIdx = getLiveCacheIndexPath();
      const tmpIdx = `${liveIdx}.tmp-${Date.now()}`;
      fs.writeFileSync(tmpIdx, html, 'utf8');
      fs.renameSync(tmpIdx, liveIdx);

      fs.writeFileSync(
        getLiveCacheMetaPath(),
        JSON.stringify({ syncedAt: Date.now(), bundledMtime, htmlHash: newHash }, null, 2)
      );

      // Prune stale cached /assets/* files no longer referenced by live HTML
      try {
        const assetsDir = path.join(liveDir, 'assets');
        if (fs.existsSync(assetsDir)) {
          const keepNames = new Set(criticalAssets.map((p) => path.basename(p)));
          fs.readdirSync(assetsDir).forEach((name) => {
            if (!keepNames.has(name)) {
              fs.rmSync(path.join(assetsDir, name), { force: true });
            }
          });
        }
      } catch {
        // ignore prune error
      }

      return { updated: true };
    } catch {
      return { updated: false };
    } finally {
      liveSyncPromise = null;
    }
  })();
  return liveSyncPromise;
}

const ALLOWED_HOSTS = new Set([
  '127.0.0.1',
  'localhost',
  'myfoodcart-hub.vercel.app',
  'the-court-of-cravings.vercel.app',
  'hoas-hub.vercel.app'
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.cmd': 'text/plain; charset=utf-8'
};

let localWebServer = null;
let localWebOrigin = '';

function resolveAppUrl(pathOrFullUrl) {
  try {
    const parsed = new URL(pathOrFullUrl, 'https://myfoodcart-hub.vercel.app');
    const rel = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (localWebOrigin) {
      return `${localWebOrigin}${rel}`;
    }
    return `https://myfoodcart-hub.vercel.app${rel}`;
  } catch {
    return localWebOrigin ? `${localWebOrigin}/u/mysuru-express/?view=pos` : APP_BASE_URL;
  }
}

function startBundledWebServer() {
  if (localWebOrigin) return Promise.resolve(localWebOrigin);
  if (!fs.existsSync(BUNDLED_INDEX_PATH)) {
    return Promise.resolve('');
  }

  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        let pathname = decodeURIComponent(reqUrl.pathname || '/');
        if (pathname === '/') {
          pathname = '/index.html';
        }

        const isIndexRequest = pathname === '/index.html';
        let filePath = isIndexRequest ? getActiveIndexPath() : resolveCachedOrBundledFile(pathname);

        if (!filePath && path.extname(pathname)) {
          const fetched = await downloadLiveAsset(pathname, 3500).catch(() => false);
          if (fetched) {
            filePath = resolveCachedOrBundledFile(pathname);
          }
        }

        if (!filePath) {
          if (path.extname(pathname)) {
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          filePath = getActiveIndexPath();
        }

        const ext = path.extname(filePath).toLowerCase();
        const mime = MIME_TYPES[ext] || 'application/octet-stream';
        const cacheHeader = ext === '.html' ? 'no-cache' : 'public, max-age=31536000';
        res.writeHead(200, {
          'Content-Type': mime,
          'Cache-Control': cacheHeader
        });
        fs.createReadStream(filePath).pipe(res);
      } catch {
        try {
          const fallbackIdx = getActiveIndexPath();
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
          fs.createReadStream(fallbackIdx).pipe(res);
        } catch {
          res.writeHead(500);
          res.end('Offline UI read error');
        }
      }
    });

    const preferredPort = IS_OWNER_FLAVOR ? 47822 : 47821;
    let triedFallbackPort = false;
    server.on('error', (err) => {
      if (err && err.code === 'EADDRINUSE' && !triedFallbackPort) {
        triedFallbackPort = true;
        server.listen(0, '127.0.0.1');
        return;
      }
      resolve('');
    });
    server.on('listening', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object' && addr.port) {
        localWebServer = server;
        localWebOrigin = `http://127.0.0.1:${addr.port}`;
        resolve(localWebOrigin);
      } else {
        resolve('');
      }
    });

    server.listen(preferredPort, '127.0.0.1');
  });
}

app.setAppUserModelId(ACTIVE_FLAVOR.appId || 'com.myfoodcart.mysuruexpress.cashier');

// Allow order alert chimes & voice announcements on Windows without extra clicks
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let mainWindow = null;

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function escapeHtml(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showDevicePickerModal(title, items) {
  return new Promise((resolve) => {
    let settled = false;
    const pickerWin = new BrowserWindow({
      width: 440,
      height: 390,
      parent: mainWindow || undefined,
      modal: Boolean(mainWindow),
      resizable: false,
      minimizable: false,
      maximizable: false,
      backgroundColor: '#1C1714',
      title,
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    const buttonsHtml = items
      .map(
        (item) =>
          `<button class="item-btn" onclick="window.location.hash='pick=' + encodeURIComponent('${escapeHtml(item.id).replace(/'/g, '%27')}')">
            <strong>${escapeHtml(item.label)}</strong>
            ${item.sub ? `<span>${escapeHtml(item.sub)}</span>` : ''}
          </button>`
      )
      .join('');

    const html = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { margin: 0; font-family: "Segoe UI", sans-serif; background: #1C1714; color: #F5EFE6; padding: 18px; }
    h2 { margin: 0 0 6px; font-size: 16px; color: #E5D5B8; }
    p { margin: 0 0 14px; font-size: 12px; color: #A8A29E; }
    .list { display: flex; flex-direction: column; gap: 8px; max-height: 245px; overflow-y: auto; }
    .item-btn { text-align: left; background: #2A2320; color: #FFFFFF; border: 1px solid rgba(212,184,134,0.35); border-radius: 10px; padding: 10px 12px; cursor: pointer; display: flex; flex-direction: column; gap: 2px; }
    .item-btn:hover { background: #3A312C; border-color: #D4B886; }
    .item-btn strong { font-size: 13px; }
    .item-btn span { font-size: 11px; color: #D4B886; }
    .cancel-btn { margin-top: 12px; width: 100%; background: transparent; color: #D6CFC7; border: 1px solid #44403C; border-radius: 8px; padding: 8px; cursor: pointer; font-weight: 600; }
  </style>
</head>
<body>
  <h2>${escapeHtml(title)}</h2>
  <p>Select your Seznik Veer or thermal printer device below:</p>
  <div class="list">${buttonsHtml}</div>
  <button class="cancel-btn" onclick="window.location.hash='cancel'">Cancel</button>
</body>
</html>`)}`;

    const finish = (val) => {
      if (settled) return;
      settled = true;
      if (!pickerWin.isDestroyed()) pickerWin.close();
      resolve(val);
    };

    pickerWin.webContents.on('did-navigate-in-page', (_e, navUrl) => {
      const hashIdx = navUrl.indexOf('#');
      if (hashIdx === -1) return;
      const hash = navUrl.slice(hashIdx + 1);
      if (hash.startsWith('pick=')) {
        finish(decodeURIComponent(hash.slice(5)));
      } else if (hash === 'cancel') {
        finish('');
      }
    });

    pickerWin.on('closed', () => finish(''));
    pickerWin.loadURL(html);
  });
}

function buildOfflineHtml() {
  return `data:text/html;charset=utf-8,${encodeURIComponent(`
<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(ACTIVE_FLAVOR.productName)} — Connection Issue</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      background: #1C1714;
      color: #F5EFE6;
      font-family: "Segoe UI", sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 24px;
    }
    .card {
      max-width: 420px;
      background: #28211D;
      border: 1px solid rgba(212, 184, 134, 0.35);
      border-radius: 14px;
      padding: 28px 24px;
    }
    h1 { margin: 0 0 10px; font-size: 20px; color: #E5D5B8; }
    p { margin: 0 0 20px; font-size: 14px; color: #D6CFC7; line-height: 1.5; }
    button {
      background: #D4B886;
      color: #1C1714;
      border: none;
      border-radius: 8px;
      padding: 10px 22px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Connection Issue</h1>
    <p>Could not reach ${escapeHtml(ACTIVE_FLAVOR.productName)}. Check the connection and click Retry.</p>
    <button onclick="window.location.href='${resolveAppUrl(APP_BASE_URL)}'">Retry Now</button>
  </div>
</body>
</html>
  `)}`;
}

function buildApplicationMenu() {
  if (IS_OWNER_FLAVOR) {
    return Menu.buildFromTemplate([
      {
        label: ACTIVE_FLAVOR.productName,
        submenu: [
          {
            label: 'Reports & Audit',
            accelerator: 'CmdOrCtrl+Home',
            click: () => mainWindow?.loadURL(resolveAppUrl('/u/mysuru-express/?view=reports'))
          },
          {
            label: 'Daily Statement',
            click: () => mainWindow?.loadURL(resolveAppUrl('/u/mysuru-express/?view=statement'))
          },
          {
            label: 'Menu Manager',
            click: () => mainWindow?.loadURL(resolveAppUrl('/u/mysuru-express/?view=menu-manager'))
          },
          {
            label: 'Live Kitchen View',
            click: () => mainWindow?.loadURL(resolveAppUrl('/u/mysuru-express/?view=kitchen'))
          },
          {
            label: 'Counter POS',
            click: () => mainWindow?.loadURL(resolveAppUrl('/u/mysuru-express/?view=pos'))
          },
          {
            label: 'Company Master HQ',
            click: () => mainWindow?.loadURL(resolveAppUrl('/master/'))
          },
          { type: 'separator' },
          {
            label: 'Reload',
            accelerator: 'CmdOrCtrl+R',
            click: async () => {
              await syncLiveWebBundle(3000);
              mainWindow?.webContents.reloadIgnoringCache();
            }
          },
          {
            label: 'Toggle Fullscreen',
            accelerator: 'F11',
            click: () => mainWindow && mainWindow.setFullScreen(!mainWindow.isFullScreen())
          },
          { type: 'separator' },
          { role: 'quit', label: 'Exit' }
        ]
      }
    ]);
  }

  return Menu.buildFromTemplate([
    {
      label: ACTIVE_FLAVOR.productName,
      submenu: [
        {
          label: 'Counter POS (Take Order)',
          accelerator: 'CmdOrCtrl+Home',
          click: () => mainWindow?.loadURL(resolveAppUrl('/u/mysuru-express/?view=pos'))
        },
        {
          label: 'Live Kitchen View',
          click: () => mainWindow?.loadURL(resolveAppUrl('/u/mysuru-express/?view=kitchen'))
        },
        {
          label: 'Split Desk (POS + Kitchen)',
          click: () => mainWindow?.loadURL(resolveAppUrl('/u/mysuru-express/?view=desk'))
        },
        { type: 'separator' },
        {
          label: 'Reload',
          accelerator: 'CmdOrCtrl+R',
          click: async () => {
            await syncLiveWebBundle(3000);
            mainWindow?.webContents.reloadIgnoringCache();
          }
        },
        {
          label: 'Toggle Fullscreen',
          accelerator: 'F11',
          click: () => mainWindow && mainWindow.setFullScreen(!mainWindow.isFullScreen())
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit' }
      ]
    }
  ]);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#1C1714',
    title: ACTIVE_FLAVOR.windowTitle,
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  const ses = mainWindow.webContents.session;

  // Enable Web Serial, Web Bluetooth, and Audio permissions for Windows POS thermal printing
  ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    try {
      const host = new URL(requestingOrigin).hostname;
      if (ALLOWED_HOSTS.has(host) && ['serial', 'bluetooth', 'media', 'notifications'].includes(permission)) {
        return true;
      }
    } catch {
      // ignore invalid origin
    }
    return false;
  });

  ses.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    try {
      const host = new URL(details.requestingUrl || '').hostname;
      if (ALLOWED_HOSTS.has(host) && ['serial', 'bluetooth', 'media', 'notifications'].includes(permission)) {
        callback(true);
        return;
      }
    } catch {
      // ignore
    }
    callback(false);
  });

  ses.setDevicePermissionHandler((details) => {
    try {
      const host = new URL(details.origin || '').hostname;
      return ALLOWED_HOSTS.has(host) && (
        details.deviceType === 'serial' ||
        details.deviceType === 'bluetooth' ||
        details.deviceType === 'usb'
      );
    } catch {
      return false;
    }
  });

  // Allow Seznik Veer COM/USB Serial port selection inside Electron
  let activeSerialPicker = false;
  ses.on('select-serial-port', async (event, portList, _webContents, callback) => {
    event.preventDefault();
    if (!Array.isArray(portList) || portList.length === 0) {
      callback('');
      return;
    }
    if (portList.length === 1) {
      callback(portList[0].portId);
      return;
    }
    if (activeSerialPicker) {
      callback('');
      return;
    }
    activeSerialPicker = true;
    try {
      const chosenId = await showDevicePickerModal(
        'Select Printer Serial / COM Port',
        portList.map((p) => ({
          id: p.portId,
          label: p.displayName || p.portName || `Serial Port ${p.portId}`,
          sub: p.portName ? `Port: ${p.portName}` : 'USB / Bluetooth COM Port'
        }))
      );
      callback(chosenId || '');
    } finally {
      activeSerialPicker = false;
    }
  });

  // Allow Bluetooth BLE printer selection inside Electron
  let bleSelectionHandled = false;
  ses.on('select-bluetooth-device', async (event, deviceList, callback) => {
    event.preventDefault();
    if (!Array.isArray(deviceList) || deviceList.length === 0 || bleSelectionHandled) {
      return;
    }
    const matchingPrinter = deviceList.find((d) =>
      /seznik|veer|pos|printer|mpt|rongta|epson|tm-/i.test(d.deviceName || '')
    );
    if (matchingPrinter) {
      bleSelectionHandled = true;
      callback(matchingPrinter.deviceId);
      setTimeout(() => { bleSelectionHandled = false; }, 1000);
      return;
    }
    bleSelectionHandled = true;
    try {
      const chosenId = await showDevicePickerModal(
        'Select Bluetooth Printer',
        deviceList.map((d) => ({
          id: d.deviceId,
          label: d.deviceName || `Bluetooth Device (${d.deviceId.slice(0, 8)})`,
          sub: 'BLE Thermal Printer'
        }))
      );
      callback(chosenId || '');
    } finally {
      setTimeout(() => { bleSelectionHandled = false; }, 500);
    }
  });

  Menu.setApplicationMenu(buildApplicationMenu());

  mainWindow.maximize();
  mainWindow.loadURL(resolveAppUrl(APP_BASE_URL));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (ALLOWED_HOSTS.has(parsed.hostname)) {
        mainWindow?.loadURL(url);
        return { action: 'deny' };
      }
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(url);
      }
    } catch {
      // ignore invalid URL
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    try {
      const parsed = new URL(url);
      if (url.startsWith('data:')) return;
      if (!ALLOWED_HOSTS.has(parsed.hostname)) {
        event.preventDefault();
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          shell.openExternal(url);
        }
      }
    } catch {
      // ignore invalid URL
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _desc, validatedURL, isMainFrame) => {
    if (isMainFrame && errorCode !== -3 && !String(validatedURL || '').startsWith('data:')) {
      mainWindow?.loadURL(buildOfflineHtml());
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function testTcp9100(ip, timeoutMs = 600) {
  const cleanIp = String(ip || '').trim();
  if (!cleanIp) return Promise.resolve(false);
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(9100, cleanIp);
  });
}

async function scanLanPort9100Printers() {
  const prefixes = new Set(['192.168.192']);
  try {
    const interfaces = os.networkInterfaces();
    Object.values(interfaces).forEach((addrs) => {
      (addrs || []).forEach((info) => {
        if (!info || info.internal || info.family !== 'IPv4') return;
        const parts = String(info.address || '').split('.');
        if (parts.length === 4 && parts[0] !== '169') {
          prefixes.add(`${parts[0]}.${parts[1]}.${parts[2]}`);
        }
      });
    });
  } catch {
    // ignore interface enumeration error
  }

  const found = [];
  for (const pfx of prefixes) {
    const hosts = pfx === '192.168.192' ? [168] : Array.from({ length: 254 }, (_, i) => i + 1);
    const results = await Promise.all(
      hosts.map(async (host) => {
        const ip = `${pfx}.${host}`;
        return (await testTcp9100(ip, 500)) ? ip : null;
      })
    );
    results.forEach((ip) => {
      if (ip && !found.includes(ip)) found.push(ip);
    });
  }
  return found;
}

function sendRawEscPosToIp(ip, buffer, timeoutMs = 8000) {
  const cleanIp = String(ip || '').trim();
  if (!cleanIp) {
    return Promise.reject(new Error('LAN printer IP is empty.'));
  }
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(err instanceof Error ? err : new Error(String(err || 'LAN printer error')));
    };

    socket.setNoDelay(true);
    socket.setTimeout(timeoutMs);
    socket.once('timeout', () => fail(new Error(`Timed out connecting to LAN printer ${cleanIp}:9100.`)));
    socket.once('error', (err) => fail(new Error(`LAN printer ${cleanIp}:9100 error: ${err?.message || 'Connection failed'}`)));
    socket.connect(9100, cleanIp, () => {
      socket.write(buffer, (writeErr) => {
        if (writeErr) {
          fail(writeErr);
          return;
        }
        // Graceful half-close + drain so EPSON TM-m30III finishes buffering raster graphics before teardown
        socket.end(() => {
          setTimeout(() => {
            if (!settled) {
              settled = true;
              socket.destroy();
              resolve({ ok: true, ip: cleanIp });
            }
          }, 350);
        });
      });
    });
  });
}

let windowsPrintMutex = Promise.resolve();

function registerPrinterIpc() {
  ipcMain.handle('printer:list', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return [];
    const list = await mainWindow.webContents.getPrintersAsync();
    return (list || []).map((p) => ({
      name: p.name,
      displayName: p.displayName || p.name,
      description: p.description || '',
      isDefault: Boolean(p.isDefault),
      status: p.status ?? 0
    }));
  });

  ipcMain.handle('printer:scan-lan', async () => {
    return scanLanPort9100Printers();
  });

  ipcMain.handle('printer:test-ip', async (_event, ip) => {
    return testTcp9100(ip, 1200);
  });

  ipcMain.handle('printer:print-raw-ip', async (_event, payload = {}) => {
    const runRawJob = async () => {
      const ip = String(payload.ip || '').trim();
      const base64 = String(payload.escposBase64 || '');
      if (!ip) throw new Error('Printer IP is required.');
      if (!base64) throw new Error('Receipt ESC/POS data is empty.');
      const buffer = Buffer.from(base64, 'base64');
      return sendRawEscPosToIp(ip, buffer);
    };

    const next = windowsPrintMutex.then(runRawJob, runRawJob);
    windowsPrintMutex = next.catch(() => {});
    return next;
  });

  ipcMain.handle('printer:print-html', async (_event, payload = {}) => {
    const runJob = () =>
      new Promise((resolve, reject) => {
        const html = String(payload.html || '');
        const printerName = String(payload.printerName || '').trim();
        const paperWidthMm = Number(payload.paperWidthMm) === 58 ? 58 : 80;
        if (!html) {
          reject(new Error('Receipt HTML is empty.'));
          return;
        }

        const printWin = new BrowserWindow({
          show: false,
          width: paperWidthMm === 58 ? 240 : 320,
          height: 600,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
          }
        });

        let finished = false;
        const cleanup = () => {
          if (!printWin.isDestroyed()) {
            printWin.close();
          }
        };

        const timeoutTimer = setTimeout(() => {
          if (!finished) {
            finished = true;
            cleanup();
            reject(new Error('Windows printer job timed out.'));
          }
        }, 15000);

        printWin.webContents.once('did-finish-load', async () => {
          try {
            const measuredHeightMicrons = await printWin.webContents.executeJavaScript(`
              (async () => {
                await Promise.all(
                  Array.from(document.images).map((img) =>
                    img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; })
                  )
                );
                return Math.max(45000, Math.ceil((document.body.scrollHeight || 300) * 264.58) + 8000);
              })();
            `);

            const printOptions = {
              silent: true,
              printBackground: true,
              margins: { marginType: 'none' },
              pageSize: {
                width: paperWidthMm * 1000,
                height: Math.min(2000000, Number(measuredHeightMicrons) || 140000)
              }
            };
            if (printerName) {
              printOptions.deviceName = printerName;
            }

            printWin.webContents.print(printOptions, (success, failureReason) => {
              if (finished) return;
              finished = true;
              clearTimeout(timeoutTimer);
              cleanup();
              if (success) {
                resolve({ ok: true, printerName: printerName || 'Default Windows Printer' });
              } else {
                reject(new Error(failureReason || 'Windows printer failed to print.'));
              }
            });
          } catch (err) {
            if (finished) return;
            finished = true;
            clearTimeout(timeoutTimer);
            cleanup();
            reject(err);
          }
        });

        printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      });

    const next = windowsPrintMutex.then(runJob, runJob);
    windowsPrintMutex = next.catch(() => {});
    return next;
  });
}

app.whenReady().then(async () => {
  hasValidLiveCache();
  await Promise.race([
    syncLiveWebBundle(2200),
    new Promise((resolve) => setTimeout(resolve, 2200))
  ]);
  await startBundledWebServer();
  registerPrinterIpc();
  createWindow();

  // Keep offline cache refreshed quietly every 15 minutes when online
  setInterval(() => {
    syncLiveWebBundle(5000);
  }, 15 * 60 * 1000);
});

app.on('will-quit', () => {
  if (localWebServer) {
    try {
      localWebServer.close();
    } catch {
      // ignore close error
    }
    localWebServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
