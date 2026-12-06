const MASTER_ICONS = [
  {
    src: '/myfoodcart-app-icon-192.png',
    sizes: '192x192',
    type: 'image/png',
    purpose: 'any maskable'
  },
  {
    src: '/myfoodcart-app-icon.png',
    sizes: '512x512',
    type: 'image/png',
    purpose: 'any maskable'
  }
];

const COC_ICONS = [
  {
    src: '/coc-app-icon-192.png',
    sizes: '192x192',
    type: 'image/png',
    purpose: 'any maskable'
  },
  {
    src: '/coc-app-icon.png',
    sizes: '512x512',
    type: 'image/png',
    purpose: 'any maskable'
  }
];

const MYSURU_EXPRESS_ICONS = [
  {
    src: '/mysuru-express-app-icon-192.png',
    sizes: '192x192',
    type: 'image/png',
    purpose: 'any maskable'
  },
  {
    src: '/mysuru-express-app-icon.png',
    sizes: '512x512',
    type: 'image/png',
    purpose: 'any maskable'
  }
];

async function fetchOutletName(outletId) {
  if (!outletId) return '';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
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

function formatSlugName(slug) {
  if (!slug) return 'Myfoodcart Store';
  const cleaned = slug.replace(/-\d+$/, '').split('-').filter(Boolean);
  if (cleaned.length === 0) return 'Myfoodcart Store';
  return cleaned.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

export default async function handler(req, res) {
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || '';
  const host = String(hostHeader).toLowerCase().split(',')[0].trim();
  const parsedUrl = new URL(req.url || '/api/manifest', 'https://localhost');

  const referer = req.headers.referer || req.headers.referrer || '';
  let refererUrl = null;
  try {
    if (referer) refererUrl = new URL(referer);
  } catch {
    refererUrl = null;
  }
  const refererPath = refererUrl ? refererUrl.pathname : '';
  const isMasterReferer = /^\/master(?:\/|$)/i.test(refererPath);
  const outletPathMatch = refererPath.match(/^\/u\/([^/?#]+)/i);
  const outletFromPath = outletPathMatch ? decodeURIComponent(outletPathMatch[1]) : '';
  const outletFromRefQuery = refererUrl
    ? (refererUrl.searchParams.get('outlet') || refererUrl.searchParams.get('restaurant') || '')
    : '';

  const mode = (parsedUrl.searchParams.get('mode') || '').trim().toLowerCase();
  const outlet = (parsedUrl.searchParams.get('outlet') || outletFromPath || outletFromRefQuery).trim();
  const rawName = (parsedUrl.searchParams.get('name') || '').trim();
  const view = (
    parsedUrl.searchParams.get('view') ||
    (refererUrl ? refererUrl.searchParams.get('view') || refererUrl.searchParams.get('mode') || '' : '')
  ).trim().toLowerCase();

  const isMasterHost = host.startsWith('myfoodcart-') || host.startsWith('hoas-') || host === 'myfoodcart.com' || host === 'www.myfoodcart.com';
  const isCocHost = host.startsWith('the-court-of-cravings');
  const useIsolatedScope = parsedUrl.searchParams.get('scoped') === '1' || Boolean(outletFromPath) || isMasterReferer || isMasterHost;
  const isMasterTarget = mode === 'master' || (isMasterReferer && !outlet) || (isMasterHost && !outlet && (!view || view === 'master'));

  let manifest;

  if (isMasterTarget) {
    const masterBasePath = useIsolatedScope ? '/master/' : '/';
    manifest = {
      id: masterBasePath,
      name: 'Myfoodcart',
      short_name: 'Myfoodcart',
      description: 'Myfoodcart Multi-Outlet Command Hub & Live Analytics',
      start_url: masterBasePath,
      scope: masterBasePath,
      display: 'standalone',
      display_override: ['window-controls-overlay', 'standalone'],
      background_color: '#1C1714',
      theme_color: '#1C1714',
      icons: MASTER_ICONS
    };
  } else if (outlet === 'court-diyanvi' || !outlet) {
    const targetOutlet = outlet || 'court-diyanvi';
    const baseScope = useIsolatedScope && !isCocHost ? `/u/${encodeURIComponent(targetOutlet)}/` : '/';
    const startParams = new URLSearchParams();
    if (baseScope === '/' && !isCocHost && outlet) {
      startParams.set('outlet', outlet);
    }
    if (view && view !== 'customer') {
      startParams.set('view', view);
    }
    const qs = startParams.toString();
    const startUrl = qs ? `${baseScope}?${qs}` : baseScope;
    const titleSuffix = view && view !== 'customer' ? ` • ${view.toUpperCase()}` : '';

    manifest = {
      id: baseScope === '/' ? startUrl : baseScope,
      name: `The Court Of Cravings${titleSuffix}`,
      short_name: 'Cravings',
      description: 'The Court Of Cravings • 100% Pure Veg Cafe',
      start_url: startUrl,
      scope: baseScope,
      display: 'standalone',
      display_override: ['window-controls-overlay', 'standalone'],
      background_color: '#1C1714',
      theme_color: '#1C1714',
      icons: COC_ICONS
    };
  } else {
    const resolvedName = rawName || (await fetchOutletName(outlet)) || formatSlugName(outlet);
    const normalizedView = view === 'admin' || view === 'owner' ? 'reports' : view;
    const baseScope = useIsolatedScope ? `/u/${encodeURIComponent(outlet)}/` : '/';
    const startParams = new URLSearchParams();
    if (!useIsolatedScope) {
      startParams.set('outlet', outlet);
    }
    if (normalizedView && normalizedView !== 'customer') {
      startParams.set('view', normalizedView);
    }
    const qs = startParams.toString();
    const startUrl = qs ? `${baseScope}?${qs}` : baseScope;
    const isAdminTarget = normalizedView === 'reports' || normalizedView === 'statement' || normalizedView === 'menu-manager';
    const appTitle = isAdminTarget ? `${resolvedName} Admin` : resolvedName;

    manifest = {
      id: baseScope === '/' ? startUrl : baseScope,
      name: appTitle,
      short_name: appTitle,
      description: `${resolvedName} • Instant Ordering & Portal`,
      start_url: startUrl,
      scope: baseScope,
      display: 'standalone',
      display_override: ['window-controls-overlay', 'standalone'],
      background_color: '#1C1714',
      theme_color: '#1C1714',
      icons: outlet === 'mysuru-express' ? MYSURU_EXPRESS_ICONS : MASTER_ICONS
    };
  }

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Vary', 'Host, Referer');
  if (parsedUrl.searchParams.has('outlet') || parsedUrl.searchParams.has('mode')) {
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
  } else {
    res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');
  }
  res.status(200).send(JSON.stringify(manifest, null, 2));
}
