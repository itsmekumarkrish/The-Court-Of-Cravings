import fs from 'node:fs';
import path from 'node:path';

let cachedHtml = null;

function loadIndexHtml() {
  if (cachedHtml) return cachedHtml;
  const candidates = [
    path.join(process.cwd(), 'dist', 'index.html'),
    path.join(process.cwd(), 'index.html')
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        cachedHtml = fs.readFileSync(filePath, 'utf8');
        return cachedHtml;
      }
    } catch {
      // try next
    }
  }
  return null;
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatSlugName(slug) {
  if (!slug) return 'Myfoodcart Store';
  const cleaned = slug.replace(/-\d+$/, '').split('-').filter(Boolean);
  if (cleaned.length === 0) return 'Myfoodcart Store';
  return cleaned.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

async function fetchOutletName(outletId) {
  if (!outletId) return '';
  if (outletId === 'court-diyanvi') return 'The Court Of Cravings';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const resp = await fetch(
      `https://court-of-cravings-default-rtdb.firebaseio.com/outlets/${encodeURIComponent(outletId)}/name.json`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!resp.ok) return '';
    const val = await resp.json();
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export default async function handler(req, res) {
  const parsedUrl = new URL(req.url || '/api/shell', 'https://localhost');
  const mode = (parsedUrl.searchParams.get('mode') || '').trim().toLowerCase();
  const rawOutlet = (parsedUrl.searchParams.get('outlet') || '').trim();
  const outlet = rawOutlet ? decodeURIComponent(rawOutlet).replace(/\/+$/, '') : '';
  const view = (parsedUrl.searchParams.get('view') || '').trim().toLowerCase();

  let html = loadIndexHtml();
  if (!html) {
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || 'hoas-hub.vercel.app';
    const host = String(hostHeader).toLowerCase().split(',')[0].trim();
    const resp = await fetch(`https://${host}/index.html`);
    html = await resp.text();
  }

  let manifestHref = '/api/manifest?mode=master&scoped=1';
  let pageTitle = 'Myfoodcart • Master Flow';
  let appleTitle = 'Myfoodcart';
  let appleIcon = '/myfoodcart-app-icon.png';

  if (mode === 'master' || !outlet) {
    manifestHref = '/api/manifest?mode=master&scoped=1';
    pageTitle = 'Myfoodcart • Master Flow';
    appleTitle = 'Myfoodcart';
    appleIcon = '/myfoodcart-app-icon.png';
  } else {
    const resolvedName = (await fetchOutletName(outlet)) || formatSlugName(outlet);
    const params = new URLSearchParams();
    params.set('outlet', outlet);
    params.set('name', resolvedName);
    params.set('scoped', '1');
    if (view && view !== 'customer') {
      params.set('view', view);
    }
    manifestHref = `/api/manifest?${params.toString()}`;
    pageTitle = `${resolvedName} • Instant Ordering & Portal`;
    appleTitle = resolvedName;
    appleIcon = outlet === 'court-diyanvi'
      ? '/coc-app-icon.png'
      : outlet === 'mysuru-express'
        ? '/mysuru-express-app-icon.png'
        : '/myfoodcart-app-icon.png';
  }

  let output = html.replace(
    /<link\s+rel="manifest"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="manifest" href="${escapeHtml(manifestHref)}" />`
  );
  output = output.replace(
    /<link\s+rel="apple-touch-icon"[^>]*href="[^"]*"[^>]*\/?>/i,
    `<link rel="apple-touch-icon" sizes="512x512" href="${escapeHtml(appleIcon)}" />`
  );
  output = output.replace(
    /<meta\s+name="apple-mobile-web-app-title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="apple-mobile-web-app-title" content="${escapeHtml(appleTitle)}" />`
  );
  output = output.replace(
    /<title>[^<]*<\/title>/i,
    `<title>${escapeHtml(pageTitle)}</title>`
  );

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  res.status(200).send(output);
}
