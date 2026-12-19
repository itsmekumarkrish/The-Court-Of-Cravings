// menuService.js - Live Per-Outlet Menu Manager & Firebase RTDB sync

import {
  CATEGORIES,
  CATEGORY_ICONS,
  COC_MASTER_MENU,
  HD_CATEGORIES,
  HD_CATEGORY_ICONS,
  COC_HD_MENU
} from '../data/menuData';
import { rtdb, normalizeCloudWriteError } from './firebaseConfig';
import { ref, onValue, set, update, remove, get } from 'firebase/database';

const MENU_STORAGE_KEY = 'coc_menu_overrides_v1';
const MENU_CHANNEL_NAME = 'coc_menu_channel_v1';
const PRIMARY_OUTLET_ID = 'court-diyanvi';
export const DEFAULT_FOOD_IMAGE = '/images/food/court-diyanvi_the_court_of_cravings.jpg';

const EMPTY_BUCKET = () => ({
  addedItems: {},
  editedItems: {},
  deletedIds: {},
  customCategories: {}
});

const EMPTY_STATE = () => ({
  regular: EMPTY_BUCKET(),
  hd: EMPTY_BUCKET(),
  outlets: {}
});

let menuChannel = null;
try {
  if (typeof window !== 'undefined' && window.BroadcastChannel) {
    menuChannel = new BroadcastChannel(MENU_CHANNEL_NAME);
  }
} catch {
  // Ignore BroadcastChannel unavailability
}

function sanitizeBucket(raw) {
  const bucket = raw && typeof raw === 'object' ? raw : {};
  return {
    addedItems: bucket.addedItems && typeof bucket.addedItems === 'object' ? bucket.addedItems : {},
    editedItems: bucket.editedItems && typeof bucket.editedItems === 'object' ? bucket.editedItems : {},
    deletedIds: bucket.deletedIds && typeof bucket.deletedIds === 'object' ? bucket.deletedIds : {},
    customCategories: bucket.customCategories && typeof bucket.customCategories === 'object' ? bucket.customCategories : {}
  };
}

function normalizeOverrides(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const outletsRaw = src.outlets && typeof src.outlets === 'object' ? src.outlets : {};
  const outlets = {};
  Object.entries(outletsRaw).forEach(([outletId, bucket]) => {
    outlets[outletId] = sanitizeBucket(bucket);
  });

  return {
    regular: sanitizeBucket(src.regular),
    hd: sanitizeBucket(src.hd),
    outlets
  };
}

/**
 * Firebase RTDB keys cannot contain ., #, $, [, ], or /
 */
function toSafeFirebaseKey(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[.#$[\]/]+/g, '_');
}

function getBucketFromState(state, outletId = PRIMARY_OUTLET_ID, menuType = 'regular') {
  if (outletId === PRIMARY_OUTLET_ID) {
    return menuType === 'hd' ? state.hd : state.regular;
  }
  return state.outlets[outletId] || EMPTY_BUCKET();
}

function getFirebaseBasePath(outletId = PRIMARY_OUTLET_ID, menuType = 'regular') {
  if (outletId === PRIMARY_OUTLET_ID) {
    return `menuOverrides/${menuType === 'hd' ? 'hd' : 'regular'}`;
  }
  return `menuOverrides/outlets/${outletId}`;
}

let memoryMenuOverrides = null;
let pendingMenuCacheTimer = null;

function stripLargeDataImagesForCache(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(stripLargeDataImagesForCache);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string' && v.startsWith('data:image/') && v.length > 1024) {
      continue;
    }
    out[k] = typeof v === 'object' ? stripLargeDataImagesForCache(v) : v;
  }
  return out;
}

function safeCacheMenuOverrides(normalized) {
  memoryMenuOverrides = normalized;
  if (typeof window === 'undefined') return;
  if (pendingMenuCacheTimer) clearTimeout(pendingMenuCacheTimer);
  pendingMenuCacheTimer = setTimeout(() => {
    pendingMenuCacheTimer = null;
    try {
      // Strip large inline base64 photos before serializing so 4+ MB multi-outlet menus never block the UI thread or overflow quota.
      const compactRaw = JSON.stringify(stripLargeDataImagesForCache(normalized));
      localStorage.setItem(MENU_STORAGE_KEY, compactRaw);
    } catch {
      try {
        localStorage.removeItem(MENU_STORAGE_KEY);
      } catch {
        // Ignore storage quota errors
      }
    }
  }, 0);
}

export function getMenuOverrides() {
  if (memoryMenuOverrides) return memoryMenuOverrides;
  if (typeof window === 'undefined') return EMPTY_STATE();
  try {
    const raw = localStorage.getItem(MENU_STORAGE_KEY);
    if (!raw) return EMPTY_STATE();
    const parsed = normalizeOverrides(JSON.parse(raw));
    memoryMenuOverrides = parsed;
    if (raw.length > 1500000) {
      safeCacheMenuOverrides(parsed);
    }
    return parsed;
  } catch {
    return EMPTY_STATE();
  }
}

function persistLocalOverrides(state) {
  const normalized = normalizeOverrides(state);
  safeCacheMenuOverrides(normalized);
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('coc-menu-updated'));
  if (menuChannel) {
    try {
      menuChannel.postMessage({ type: 'MENU_UPDATED', timestamp: Date.now() });
    } catch {
      // Ignore BroadcastChannel error
    }
  }
}

export function subscribeToMenuOverrides(callback) {
  const handleUpdate = () => {
    callback(getMenuOverrides());
  };

  if (menuChannel) {
    menuChannel.onmessage = handleUpdate;
  }

  const handleStorage = (e) => {
    if (e.key === MENU_STORAGE_KEY) {
      handleUpdate();
    }
  };
  window.addEventListener('storage', handleStorage);
  window.addEventListener('coc-menu-updated', handleUpdate);

  let unsubscribeFirebase = null;
  try {
    const overridesRef = ref(rtdb, 'menuOverrides');
    unsubscribeFirebase = onValue(
      overridesRef,
      (snapshot) => {
        const val = snapshot.val();
        const normalized = normalizeOverrides(val);
        safeCacheMenuOverrides(normalized);
        callback(normalized);
      },
      (err) => {
        console.warn('Menu overrides listener note:', err.message);
      }
    );
  } catch (err) {
    console.warn('Firebase menu subscribe note:', err);
  }

  return () => {
    if (menuChannel) {
      menuChannel.onmessage = null;
    }
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('coc-menu-updated', handleUpdate);
    if (typeof unsubscribeFirebase === 'function') {
      unsubscribeFirebase();
    }
  };
}

export async function syncMenuFromCloud() {
  try {
    const snapshot = await get(ref(rtdb, 'menuOverrides'));
    const normalized = normalizeOverrides(snapshot.val());
    persistLocalOverrides(normalized);
    return normalized;
  } catch (err) {
    console.warn('Menu cloud sync note:', err.message);
    return getMenuOverrides();
  }
}

/**
 * Merge outlet defaults + Firebase/localStorage overrides
 */
export function getEffectiveMenu(
  menuType = 'regular',
  { includeOutOfStock = false, overrides = null, outletId = PRIMARY_OUTLET_ID } = {}
) {
  const isPrimary = outletId === PRIMARY_OUTLET_ID;
  const isHd = isPrimary && menuType === 'hd';

  const baseDishes = isPrimary ? (isHd ? COC_HD_MENU : COC_MASTER_MENU) : [];
  const baseCategories = isPrimary ? (isHd ? HD_CATEGORIES : CATEGORIES) : [];
  const baseIcons = isPrimary ? (isHd ? HD_CATEGORY_ICONS : CATEGORY_ICONS) : {};

  const state = overrides ? normalizeOverrides(overrides) : getMenuOverrides();
  const bucket = getBucketFromState(state, outletId, isHd ? 'hd' : 'regular');

  const mergedBase = baseDishes
    .filter(dish => !bucket.deletedIds[dish.id])
    .map(dish => {
      const edit = bucket.editedItems[dish.id];
      return {
        ...dish,
        ...(edit || {}),
        id: dish.id,
        isCustom: false,
        isEdited: Boolean(edit),
        outOfStock: Boolean(edit?.outOfStock)
      };
    });

  const addedList = Object.entries(bucket.addedItems)
    .map(([key, item]) => (
      item && typeof item === 'object'
        ? {
            ...item,
            id: item.id || key,
            isCustom: true,
            isEdited: false,
            outOfStock: Boolean(item.outOfStock)
          }
        : null
    ))
    .filter(Boolean)
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  const canonicalOrder = isHd ? HD_CATEGORIES : CATEGORIES;
  const categoryRank = new Map(canonicalOrder.map((cat, idx) => [cat, idx]));
  const getCategoryRank = (cat) => {
    const rank = categoryRank.get(cat);
    return rank !== undefined ? rank : Number.MAX_SAFE_INTEGER;
  };

  const allItems = [...addedList, ...mergedBase].sort(
    (a, b) => getCategoryRank(a.category) - getCategoryRank(b.category)
  );
  const visibleItems = includeOutOfStock ? allItems : allItems.filter(item => !item.outOfStock);

  const categoryIcons = { ...baseIcons };
  Object.values(bucket.customCategories).forEach(catObj => {
    if (catObj?.name) {
      categoryIcons[catObj.name] = catObj.icon || '🍽️';
    }
  });

  const categorySet = new Set(baseCategories);
  Object.values(bucket.customCategories).forEach(catObj => {
    if (catObj?.name) categorySet.add(catObj.name);
  });
  allItems.forEach(item => {
    if (item.category) categorySet.add(item.category);
  });

  let categories = Array.from(categorySet).sort(
    (a, b) => getCategoryRank(a) - getCategoryRank(b)
  );
  if (!includeOutOfStock) {
    const activeCats = new Set(visibleItems.map(i => i.category));
    categories = categories.filter(cat => activeCats.has(cat));
  }

  return {
    items: visibleItems,
    allItems,
    categories,
    categoryIcons,
    customCount: addedList.length,
    editedCount: Object.keys(bucket.editedItems).length,
    deletedCount: Object.keys(bucket.deletedIds).length,
    outOfStockCount: allItems.filter(i => i.outOfStock).length
  };
}

/**
 * Split categories cleanly into balanced horizontal rows for mobile/desktop carousel
 */
export function splitCategoriesIntoRows(categories = [], trailingTokens = []) {
  const combined = ['ALL', ...categories, ...trailingTokens];
  if (combined.length <= 6) return [combined];
  const rowCount = 3;
  const chunkSize = Math.ceil(combined.length / rowCount);
  const rows = [];
  for (let i = 0; i < combined.length; i += chunkSize) {
    rows.push(combined.slice(i, i + chunkSize));
  }
  return rows;
}

/**
 * Copy all active dishes & category icons from one outlet as starter menu for a newly created outlet
 */
export async function copyMenuToOutlet(sourceOutletId, targetOutletId) {
  if (!sourceOutletId || !targetOutletId || targetOutletId === PRIMARY_OUTLET_ID) return;
  const overrides = await syncMenuFromCloud();
  const sourceMenu = getEffectiveMenu('regular', {
    includeOutOfStock: true,
    overrides,
    outletId: sourceOutletId
  });

  const targetBucket = EMPTY_BUCKET();
  sourceMenu.categories.forEach(catName => {
    const key = toSafeFirebaseKey(catName);
    if (key) {
      targetBucket.customCategories[key] = {
        name: catName,
        icon: sourceMenu.categoryIcons[catName] || '🍽️'
      };
    }
  });

  sourceMenu.allItems.forEach((dish, index) => {
    const newId = `item-${Date.now()}-${index}`;
    targetBucket.addedItems[newId] = {
      id: newId,
      name: dish.name,
      category: dish.category,
      price: Number(dish.price) || 0,
      description: dish.description || '',
      image: dish.image || DEFAULT_FOOD_IMAGE,
      outOfStock: Boolean(dish.outOfStock),
      createdAt: new Date().toISOString()
    };
  });

  try {
    await set(ref(rtdb, `menuOverrides/outlets/${targetOutletId}`), targetBucket);
  } catch (err) {
    throw normalizeCloudWriteError(err);
  }
  overrides.outlets[targetOutletId] = targetBucket;
  persistLocalOverrides(overrides);
}

/**
 * Add a new dish or edit an existing dish for a specific outlet
 */
export async function saveMenuDish(
  menuType = 'regular',
  {
    id = null,
    isCustom = false,
    name,
    nameKn = '',
    category,
    categoryIcon = '🍽️',
    price,
    description = '',
    descriptionKn = '',
    image = '',
    outOfStock = false
  },
  outletId = PRIMARY_OUTLET_ID
) {
  const isPrimary = outletId === PRIMARY_OUTLET_ID;
  const mode = isPrimary && menuType === 'hd' ? 'hd' : 'regular';
  const cleanName = String(name || '').trim();
  const cleanNameKn = String(nameKn || '').trim();
  const cleanCategory = String(category || '').trim().toUpperCase();
  const numericPrice = Math.max(0, Number(price) || 0);
  const cleanDescription = String(description || '').trim();
  const cleanDescriptionKn = String(descriptionKn || '').trim();
  const cleanImage = String(image || '').trim() || DEFAULT_FOOD_IMAGE;

  if (!cleanName) throw new Error('Please enter a food name.');
  if (!cleanCategory) throw new Error('Please choose or enter a category.');

  const baseCategories = isPrimary ? (mode === 'hd' ? HD_CATEGORIES : CATEGORIES) : [];
  const state = getMenuOverrides();
  if (!isPrimary && !state.outlets[outletId]) {
    state.outlets[outletId] = EMPTY_BUCKET();
  }
  const bucket = getBucketFromState(state, outletId, mode);
  const basePath = getFirebaseBasePath(outletId, mode);
  const catKey = toSafeFirebaseKey(cleanCategory);

  if (!baseCategories.includes(cleanCategory) && catKey) {
    bucket.customCategories[catKey] = {
      name: cleanCategory,
      icon: categoryIcon || '🍽️'
    };
  }

  const baseDishes = isPrimary ? (mode === 'hd' ? COC_HD_MENU : COC_MASTER_MENU) : [];
  const isDefaultDish = id ? baseDishes.some(d => d.id === id) : false;

  if (id && isDefaultDish && !isCustom) {
    const patch = {
      name: cleanName,
      nameKn: cleanNameKn,
      category: cleanCategory,
      price: numericPrice,
      description: cleanDescription,
      descriptionKn: cleanDescriptionKn,
      image: cleanImage,
      outOfStock: Boolean(outOfStock),
      updatedAt: new Date().toISOString()
    };
    try {
      await Promise.all([
        set(ref(rtdb, `${basePath}/editedItems/${id}`), patch),
        !baseCategories.includes(cleanCategory) && catKey
          ? set(ref(rtdb, `${basePath}/customCategories/${catKey}`), bucket.customCategories[catKey])
          : Promise.resolve()
      ]);
    } catch (err) {
      throw normalizeCloudWriteError(err);
    }
    bucket.editedItems[id] = patch;
    persistLocalOverrides(state);
    return { id, ...patch, isCustom: false };
  }

  const dishId = id || `${mode === 'hd' ? 'hd-' : ''}custom-${Date.now()}`;
  const customDish = {
    id: dishId,
    name: cleanName,
    nameKn: cleanNameKn,
    category: cleanCategory,
    price: numericPrice,
    description: cleanDescription,
    descriptionKn: cleanDescriptionKn,
    image: cleanImage,
    outOfStock: Boolean(outOfStock),
    createdAt: bucket.addedItems[dishId]?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  try {
    await Promise.all([
      set(ref(rtdb, `${basePath}/addedItems/${dishId}`), customDish),
      !baseCategories.includes(cleanCategory) && catKey
        ? set(ref(rtdb, `${basePath}/customCategories/${catKey}`), bucket.customCategories[catKey])
        : Promise.resolve()
    ]);
  } catch (err) {
    throw normalizeCloudWriteError(err);
  }
  bucket.addedItems[dishId] = customDish;
  persistLocalOverrides(state);

  return { ...customDish, isCustom: true };
}

/**
 * Toggle temporary Out-of-Stock status for any dish in an outlet
 */
export async function toggleDishStock(menuType = 'regular', dish, outletId = PRIMARY_OUTLET_ID) {
  if (!dish?.id) return;
  const isPrimary = outletId === PRIMARY_OUTLET_ID;
  const mode = isPrimary && menuType === 'hd' ? 'hd' : 'regular';
  const state = getMenuOverrides();
  if (!isPrimary && !state.outlets[outletId]) {
    state.outlets[outletId] = EMPTY_BUCKET();
  }
  const bucket = getBucketFromState(state, outletId, mode);
  const basePath = getFirebaseBasePath(outletId, mode);
  const nextOutOfStock = !dish.outOfStock;

  if (dish.isCustom || bucket.addedItems[dish.id]) {
    if (!bucket.addedItems[dish.id]) return;
    const updatedAt = new Date().toISOString();
    try {
      await update(ref(rtdb, `${basePath}/addedItems/${dish.id}`), {
        outOfStock: nextOutOfStock,
        updatedAt
      });
    } catch (err) {
      throw normalizeCloudWriteError(err);
    }
    bucket.addedItems[dish.id] = {
      ...bucket.addedItems[dish.id],
      outOfStock: nextOutOfStock,
      updatedAt
    };
    persistLocalOverrides(state);
  } else {
    const updatedAt = new Date().toISOString();
    try {
      await update(ref(rtdb, `${basePath}/editedItems/${dish.id}`), {
        outOfStock: nextOutOfStock,
        updatedAt
      });
    } catch (err) {
      throw normalizeCloudWriteError(err);
    }
    bucket.editedItems[dish.id] = {
      ...(bucket.editedItems[dish.id] || {}),
      outOfStock: nextOutOfStock,
      updatedAt
    };
    persistLocalOverrides(state);
  }
}

/**
 * Delete a custom dish or remove a default dish from an outlet's live menu
 */
export async function deleteMenuDish(menuType = 'regular', dish, outletId = PRIMARY_OUTLET_ID) {
  if (!dish?.id) return;
  const isPrimary = outletId === PRIMARY_OUTLET_ID;
  const mode = isPrimary && menuType === 'hd' ? 'hd' : 'regular';
  const state = getMenuOverrides();
  if (!isPrimary && !state.outlets[outletId]) {
    state.outlets[outletId] = EMPTY_BUCKET();
  }
  const bucket = getBucketFromState(state, outletId, mode);
  const basePath = getFirebaseBasePath(outletId, mode);

  if (dish.isCustom || bucket.addedItems[dish.id]) {
    try {
      await remove(ref(rtdb, `${basePath}/addedItems/${dish.id}`));
    } catch (err) {
      throw normalizeCloudWriteError(err);
    }
    delete bucket.addedItems[dish.id];
    persistLocalOverrides(state);
  } else {
    try {
      await Promise.all([
        set(ref(rtdb, `${basePath}/deletedIds/${dish.id}`), true),
        remove(ref(rtdb, `${basePath}/editedItems/${dish.id}`))
      ]);
    } catch (err) {
      throw normalizeCloudWriteError(err);
    }
    bucket.deletedIds[dish.id] = true;
    delete bucket.editedItems[dish.id];
    persistLocalOverrides(state);
  }
}

/**
 * Resize and compress a user-uploaded food photo into a fast square JPEG data URL
 */
export function compressImageToDataUrl(file, maxSize = 420, quality = 0.78) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('Please choose a valid image file (JPG, PNG, or WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format. Please choose another photo.'));
      img.onload = () => {
        const size = Math.min(maxSize, Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result);
          return;
        }

        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minSide) / 2);
        const sy = Math.max(0, (img.height - minSide) / 2);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
