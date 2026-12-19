// outletService.js - Parent Company (Myfoodcart) & Multi-Outlet registry synced via Firebase RTDB

import { rtdb, normalizeCloudWriteError } from './firebaseConfig';
import { ref, onValue, set, update, remove, get } from 'firebase/database';

const OUTLETS_STORAGE_KEY = 'coc_master_outlets_v1';
const COMPANY_STORAGE_KEY = 'coc_master_company_v1';
const OUTLETS_CHANNEL_NAME = 'coc_outlets_channel_v1';

export const DEFAULT_COMPANY_CONFIG = {
  companyName: 'Myfoodcart',
  masterPassword: 'SyedDhanush@143',
  companyLogo: '/myfoodcart-square.jpg'
};

export const DEFAULT_TAKE_ORDER_PIN = '3752';

export const OUTLET_PERMISSION_VIEWS = [
  { key: 'pos', label: 'Counter POS', description: 'Take Order & Billing screen' },
  { key: 'delivery', label: 'Swiggy / Zomato', description: 'Aggregator Order Dashboard & KOT slips' },
  { key: 'kitchen', label: 'Kitchen View', description: 'Standalone Live Kitchen Order Feed' },
  { key: 'desk', label: 'Counter Desk', description: 'Split POS + Kitchen screen' },
  { key: 'reports', label: 'Reports', description: 'Sales, Cash & Online audit' },
  { key: 'statement', label: 'Statement', description: 'Day-by-day settlement table' },
  { key: 'menu-manager', label: 'Menu Manager', description: 'Add, edit, price & stock dishes' },
  { key: 'qr', label: 'QR Stand', description: 'Table & counter QR code cards' },
  { key: 'profile', label: 'Profile & PINs', description: 'Outlet info, logo & PIN settings' }
];

function isNonCocOutlet(outletId = '') {
  const clean = String(outletId || '').trim().toLowerCase();
  return Boolean(clean) && clean !== 'court-diyanvi';
}

export function getDefaultOutletPermissions(outletId = '', defaultView = 'customer') {
  const isNonCoc = isNonCocOutlet(outletId);
  const isPosOutlet = isNonCoc || defaultView === 'pos';
  return {
    cashier: {
      pos: true,
      delivery: isNonCoc,
      kitchen: isPosOutlet,
      desk: !isPosOutlet,
      reports: false,
      statement: false,
      'menu-manager': false,
      qr: false,
      profile: false
    },
    admin: {
      pos: true,
      delivery: isNonCoc,
      kitchen: true,
      desk: true,
      reports: true,
      statement: true,
      'menu-manager': true,
      qr: true,
      profile: true
    }
  };
}

export function normalizeOutletPermissions(rawPermissions, outletId = '', defaultView = 'customer') {
  const defaults = getDefaultOutletPermissions(outletId, defaultView);
  const src = rawPermissions && typeof rawPermissions === 'object' ? rawPermissions : {};
  const rawCashier = src.cashier && typeof src.cashier === 'object' ? src.cashier : {};
  const rawAdmin = src.admin && typeof src.admin === 'object' ? src.admin : {};

  const cashier = {};
  const admin = {};
  OUTLET_PERMISSION_VIEWS.forEach(({ key }) => {
    cashier[key] = rawCashier[key] !== undefined ? Boolean(rawCashier[key]) : Boolean(defaults.cashier[key]);
    admin[key] = rawAdmin[key] !== undefined ? Boolean(rawAdmin[key]) : Boolean(defaults.admin[key]);
  });

  return { cashier, admin };
}

export function canRoleAccessView(outlet, role, view) {
  if (!view || view === 'customer') return true;
  if (view === 'delivery' && !isNonCocOutlet(outlet?.id)) return false;
  if (role === 'master') return true;
  if (!outlet || (role !== 'admin' && role !== 'cashier')) return false;
  if (view === 'delivery' && isNonCocOutlet(outlet.id)) return true;
  const defaultView = outlet.defaultView === 'pos' || isNonCocOutlet(outlet.id) ? 'pos' : 'customer';
  const perms = normalizeOutletPermissions(outlet.permissions, outlet.id, defaultView);
  return Boolean(perms[role]?.[view]);
}

export const PRIMARY_OUTLET = {
  id: 'court-diyanvi',
  name: 'The Court Of Cravings',
  shortName: 'The Court Of Cravings',
  tagline: '100% Pure Veg Cafe',
  branchName: '',
  phone: '',
  address: '',
  gstin: '',
  currency: '₹',
  logo: '/logo.png',
  logoWhite: '/logo-white.png',
  staffPin: '37004677',
  takeOrderPin: '2020',
  defaultView: 'customer',
  permissions: getDefaultOutletPermissions('court-diyanvi', 'customer'),
  hasCocHd: true,
  isPrimary: true,
  isActive: true
};

export const MYSURU_EXPRESS_FALLBACK = {
  id: 'mysuru-express',
  name: 'Mysuru Express',
  shortName: 'Mysuru Express',
  tagline: '100% Pure Veg',
  branchName: '',
  phone: '',
  address: '',
  gstin: '',
  currency: '₹',
  logo: '/mysuru-express-logo.png',
  logoWhite: '/mysuru-express-logo-white.png',
  printerHeaderImage: '/mysuru-express-printer-header.png',
  staffPin: '1234',
  takeOrderPin: DEFAULT_TAKE_ORDER_PIN,
  defaultView: 'pos',
  permissions: getDefaultOutletPermissions('mysuru-express', 'pos'),
  hasCocHd: false,
  isPrimary: false,
  isActive: true
};

let outletChannel = null;
try {
  if (typeof window !== 'undefined' && window.BroadcastChannel) {
    outletChannel = new BroadcastChannel(OUTLETS_CHANNEL_NAME);
  }
} catch {
  // Ignore BroadcastChannel unavailability
}

function normalizeCompanyConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawName = String(src.companyName || '').trim();
  const resolvedName = !rawName || rawName === 'HOAS' ? DEFAULT_COMPANY_CONFIG.companyName : rawName;
  const rawLogo = src.companyLogo !== undefined ? String(src.companyLogo || '').trim() : '';
  const resolvedLogo = !rawLogo || rawLogo === '/hoas-logo.jpg' ? DEFAULT_COMPANY_CONFIG.companyLogo : rawLogo;
  return {
    companyName: resolvedName,
    masterPassword: String(src.masterPassword || DEFAULT_COMPANY_CONFIG.masterPassword).trim() || DEFAULT_COMPANY_CONFIG.masterPassword,
    companyLogo: resolvedLogo
  };
}

function normalizeOutletsMap(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const primaryRaw = src[PRIMARY_OUTLET.id] || {};
  const primaryDefaultView = primaryRaw.defaultView === 'pos' ? 'pos' : 'customer';
  const list = [
    {
      ...PRIMARY_OUTLET,
      ...primaryRaw,
      id: PRIMARY_OUTLET.id,
      takeOrderPin: primaryRaw.takeOrderPin || PRIMARY_OUTLET.takeOrderPin,
      defaultView: primaryDefaultView,
      permissions: normalizeOutletPermissions(primaryRaw.permissions, PRIMARY_OUTLET.id, primaryDefaultView),
      hasCocHd: true,
      isPrimary: true,
      isActive: primaryRaw.isActive !== false
    }
  ];

  Object.entries(src).forEach(([key, val]) => {
    if (key === PRIMARY_OUTLET.id || !val || typeof val !== 'object') return;
    const outletId = val.id || key;
    const resolvedDefaultView =
      val.defaultView === 'pos' || isNonCocOutlet(outletId)
        ? 'pos'
        : 'customer';
    list.push({
      id: outletId,
      name: String(val.name || 'Unnamed Outlet').trim(),
      shortName: String(val.shortName || val.name || 'Outlet').trim(),
      tagline: String(val.tagline || '100% Pure Veg').trim(),
      branchName: String(val.branchName || '').trim(),
      phone: String(val.phone || '').trim(),
      address: String(val.address || '').trim(),
      gstin: String(val.gstin || '').trim(),
      currency: val.currency || '₹',
      logo: val.logo || ((outletId === 'mysuru-express' || key === 'mysuru-express') ? '/mysuru-express-logo.png' : ''),
      logoWhite:
        (outletId === 'mysuru-express' || key === 'mysuru-express') && (!val.logoWhite || val.logoWhite === '/mysuru-express-logo.png')
          ? '/mysuru-express-logo-white.png'
          : (val.logoWhite || val.logo || ''),
      printerHeaderImage:
        val.printerHeaderImage ||
        (outletId === 'mysuru-express' || key === 'mysuru-express'
          ? '/mysuru-express-printer-header.png'
          : ''),
      staffPin: String(val.staffPin || '1234').trim(),
      takeOrderPin: String(val.takeOrderPin || DEFAULT_TAKE_ORDER_PIN).trim(),
      hasCocHd: false,
      isPrimary: false,
      isActive: val.isActive !== false,
      defaultView: resolvedDefaultView,
      permissions: normalizeOutletPermissions(val.permissions, outletId, resolvedDefaultView),
      createdAt: val.createdAt || ''
    });
  });

  return list;
}

export function getCompanyConfig() {
  if (typeof window === 'undefined') return { ...DEFAULT_COMPANY_CONFIG };
  try {
    const raw = localStorage.getItem(COMPANY_STORAGE_KEY);
    return raw ? normalizeCompanyConfig(JSON.parse(raw)) : { ...DEFAULT_COMPANY_CONFIG };
  } catch {
    return { ...DEFAULT_COMPANY_CONFIG };
  }
}

export function getOutlets({ includeInactive = true } = {}) {
  if (typeof window === 'undefined') return [PRIMARY_OUTLET];
  let list = [PRIMARY_OUTLET];
  try {
    const raw = localStorage.getItem(OUTLETS_STORAGE_KEY);
    if (raw) {
      list = normalizeOutletsMap(JSON.parse(raw));
    }
  } catch {
    list = [PRIMARY_OUTLET];
  }
  return includeInactive ? list : list.filter(o => o.isActive !== false);
}

export function getOutletById(outletId) {
  const all = getOutlets({ includeInactive: true });
  const matched = all.find(o => o.id === outletId);
  if (matched) return matched;
  if (outletId === 'mysuru-express') return MYSURU_EXPRESS_FALLBACK;
  return all[0] || PRIMARY_OUTLET;
}

export function getDefaultOutletView(outletId) {
  if (!outletId) return 'customer';
  const all = getOutlets({ includeInactive: true });
  const matched = all.find(o => o.id === outletId);
  if (matched?.defaultView === 'pos' || isNonCocOutlet(outletId)) {
    return 'pos';
  }
  return 'customer';
}

function broadcastOutletUpdate(type) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('coc-outlets-updated'));
  if (outletChannel) {
    outletChannel.postMessage({ type, timestamp: Date.now() });
  }
}

function persistLocalOutlets(mapObj) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OUTLETS_STORAGE_KEY, JSON.stringify(mapObj || {}));
  } catch {
    // Ignore storage issues
  }
  broadcastOutletUpdate('OUTLETS_UPDATED');
}

function persistLocalCompany(configObj) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(COMPANY_STORAGE_KEY, JSON.stringify(normalizeCompanyConfig(configObj)));
  } catch {
    // Ignore storage issues
  }
  broadcastOutletUpdate('COMPANY_UPDATED');
}

export function subscribeToCompanyAndOutlets(onOutletsChange, onCompanyChange = () => {}) {
  const handleLocal = () => {
    onOutletsChange(getOutlets({ includeInactive: true }));
    onCompanyChange(getCompanyConfig());
  };

  if (outletChannel) {
    outletChannel.onmessage = handleLocal;
  }
  window.addEventListener('storage', handleLocal);
  window.addEventListener('coc-outlets-updated', handleLocal);

  let unsubOutlets = null;
  let unsubCompany = null;
  try {
    unsubOutlets = onValue(ref(rtdb, 'outlets'), (snap) => {
      const val = snap.val() || {};
      try {
        localStorage.setItem(OUTLETS_STORAGE_KEY, JSON.stringify(val));
      } catch {
        // Ignore storage issues
      }
      onOutletsChange(normalizeOutletsMap(val));
    });
    unsubCompany = onValue(ref(rtdb, 'companyConfig'), (snap) => {
      const val = snap.val() || {};
      const norm = normalizeCompanyConfig(val);
      try {
        localStorage.setItem(COMPANY_STORAGE_KEY, JSON.stringify(norm));
      } catch {
        // Ignore storage issues
      }
      onCompanyChange(norm);
    });
  } catch (err) {
    console.warn('Company/outlet listener note:', err);
  }

  return () => {
    if (outletChannel) outletChannel.onmessage = null;
    window.removeEventListener('storage', handleLocal);
    window.removeEventListener('coc-outlets-updated', handleLocal);
    if (typeof unsubOutlets === 'function') unsubOutlets();
    if (typeof unsubCompany === 'function') unsubCompany();
  };
}

export async function syncCompanyAndOutletsFromCloud() {
  try {
    const [outletsSnap, companySnap] = await Promise.all([
      get(ref(rtdb, 'outlets')),
      get(ref(rtdb, 'companyConfig'))
    ]);
    const outletsVal = outletsSnap.val() || {};
    const companyVal = companySnap.val() || {};
    persistLocalOutlets(outletsVal);
    persistLocalCompany(companyVal);
    return {
      outlets: normalizeOutletsMap(outletsVal),
      company: normalizeCompanyConfig(companyVal)
    };
  } catch (err) {
    console.warn('Outlet cloud sync note:', err);
    return {
      outlets: getOutlets({ includeInactive: true }),
      company: getCompanyConfig()
    };
  }
}

export async function updateCompanyConfig({ companyName, masterPassword, companyLogo }) {
  const current = getCompanyConfig();
  const next = normalizeCompanyConfig({
    companyName: companyName !== undefined ? companyName : current.companyName,
    masterPassword: masterPassword !== undefined ? masterPassword : current.masterPassword,
    companyLogo: companyLogo !== undefined ? companyLogo : current.companyLogo
  });
  try {
    await set(ref(rtdb, 'companyConfig'), next);
  } catch (err) {
    throw normalizeCloudWriteError(err);
  }
  persistLocalCompany(next);
  return next;
}

function slugifyOutletId(name) {
  const base = String(name || 'outlet')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 22) || 'outlet';
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `${base}-${suffix}`;
}

function getRawOutletsMap() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(OUTLETS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function createOutlet({
  name,
  tagline = 'Fresh Kitchen & Cafe',
  branchName = '',
  phone = '',
  address = '',
  gstin = '',
  staffPin = '1234',
  takeOrderPin = DEFAULT_TAKE_ORDER_PIN,
  defaultView = 'pos',
  permissions = null,
  logo = '',
  currency = '₹'
}) {
  const cleanName = String(name || '').trim();
  const cleanPin = String(staffPin || '').replace(/\D/g, '');
  const cleanTakeOrderPin = String(takeOrderPin || DEFAULT_TAKE_ORDER_PIN).replace(/\D/g, '');
  if (!cleanName) throw new Error('Please enter the new outlet name.');
  if (cleanPin.length < 4) throw new Error('Admin PIN must be at least 4 digits.');
  if (cleanTakeOrderPin.length < 4) throw new Error('Cashier PIN must be at least 4 digits.');

  const id = slugifyOutletId(cleanName);
  const resolvedDefaultView = defaultView === 'customer' ? 'customer' : 'pos';
  const newOutlet = {
    id,
    name: cleanName,
    shortName: cleanName,
    tagline: String(tagline || 'Fresh Kitchen & Cafe').trim(),
    branchName: String(branchName || '').trim(),
    phone: String(phone || '').trim(),
    address: String(address || '').trim(),
    gstin: String(gstin || '').trim().toUpperCase(),
    currency: currency || '₹',
    logo: logo || '',
    logoWhite: logo || '',
    staffPin: cleanPin,
    takeOrderPin: cleanTakeOrderPin,
    defaultView: resolvedDefaultView,
    permissions: normalizeOutletPermissions(permissions, id, resolvedDefaultView),
    hasCocHd: false,
    isPrimary: false,
    isActive: true,
    createdAt: new Date().toISOString()
  };

  try {
    await set(ref(rtdb, `outlets/${id}`), newOutlet);
  } catch (err) {
    throw normalizeCloudWriteError(err);
  }
  const map = getRawOutletsMap();
  map[id] = newOutlet;
  persistLocalOutlets(map);
  return newOutlet;
}

export async function updateOutlet(outletId, patch) {
  if (!outletId) throw new Error('Missing outlet ID.');
  const existing = getOutletById(outletId);
  const cleanPin = patch.staffPin !== undefined
    ? String(patch.staffPin).replace(/\D/g, '')
    : existing.staffPin;
  const cleanTakeOrderPin = patch.takeOrderPin !== undefined
    ? String(patch.takeOrderPin).replace(/\D/g, '')
    : (existing.takeOrderPin || DEFAULT_TAKE_ORDER_PIN);
  if (cleanPin.length < 4) throw new Error('Admin PIN must be at least 4 digits.');
  if (cleanTakeOrderPin.length < 4) throw new Error('Cashier PIN must be at least 4 digits.');

  const resolvedDefaultView = patch.defaultView !== undefined
    ? (patch.defaultView === 'pos' ? 'pos' : 'customer')
    : (existing.defaultView === 'pos' || isNonCocOutlet(outletId) ? 'pos' : 'customer');
  const resolvedPermissions = normalizeOutletPermissions(
    patch.permissions !== undefined ? patch.permissions : existing.permissions,
    outletId,
    resolvedDefaultView
  );

  const updated = {
    ...existing,
    ...patch,
    id: outletId,
    shortName: String(patch.name || existing.name).trim(),
    branchName: patch.branchName !== undefined ? String(patch.branchName || '').trim() : (existing.branchName || ''),
    phone: patch.phone !== undefined ? String(patch.phone || '').trim() : (existing.phone || ''),
    address: patch.address !== undefined ? String(patch.address || '').trim() : (existing.address || ''),
    gstin: patch.gstin !== undefined ? String(patch.gstin || '').trim().toUpperCase() : (existing.gstin || ''),
    staffPin: cleanPin,
    takeOrderPin: cleanTakeOrderPin,
    defaultView: resolvedDefaultView,
    permissions: resolvedPermissions,
    hasCocHd: outletId === PRIMARY_OUTLET.id,
    isPrimary: outletId === PRIMARY_OUTLET.id,
    updatedAt: new Date().toISOString()
  };

  try {
    await update(ref(rtdb, `outlets/${outletId}`), updated);
  } catch (err) {
    throw normalizeCloudWriteError(err);
  }
  const map = getRawOutletsMap();
  map[outletId] = updated;
  persistLocalOutlets(map);
  return updated;
}

export async function deleteOutlet(outletId) {
  if (!outletId || outletId === PRIMARY_OUTLET.id) {
    throw new Error('The primary outlet cannot be deleted.');
  }
  try {
    await remove(ref(rtdb, `outlets/${outletId}`));
  } catch (err) {
    throw normalizeCloudWriteError(err);
  }
  const map = getRawOutletsMap();
  delete map[outletId];
  persistLocalOutlets(map);
}
