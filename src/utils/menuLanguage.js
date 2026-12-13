import { useState, useEffect } from 'react';
import {
  CATEGORY_KANNADA_MAP,
  DISH_KANNADA_MAP,
  MENU_UI_STRINGS
} from '../data/menuKannadaData';

const MENU_LANG_STORAGE_KEY = 'coc_menu_language_v1';
const MENU_LANG_EVENT = 'coc-menu-language-updated';
const KANNADA_EXCLUDED_OUTLET_IDS = new Set(['court-diyanvi']);

export function isKannadaSupportedOutlet(outletId = '') {
  const clean = String(outletId || '').trim().toLowerCase();
  return Boolean(clean) && !KANNADA_EXCLUDED_OUTLET_IDS.has(clean);
}

export function normalizeMenuLanguage(lang) {
  return lang === 'kn' ? 'kn' : 'en';
}

export function getMenuLanguage() {
  if (typeof window === 'undefined') return 'en';
  try {
    return normalizeMenuLanguage(localStorage.getItem(MENU_LANG_STORAGE_KEY));
  } catch {
    return 'en';
  }
}

export function setMenuLanguage(lang) {
  const next = normalizeMenuLanguage(lang);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(MENU_LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
    window.dispatchEvent(new CustomEvent(MENU_LANG_EVENT, { detail: next }));
  }
  return next;
}

/**
 * React hook keeping EN | ಕನ್ನಡ state synchronized across Customer Menu, Counter POS & Menu Manager.
 */
export function useMenuLanguage() {
  const [lang, setLangState] = useState(() => getMenuLanguage());

  useEffect(() => {
    const sync = () => setLangState(getMenuLanguage());
    const onStorage = (e) => {
      if (e.key === MENU_LANG_STORAGE_KEY) sync();
    };
    window.addEventListener(MENU_LANG_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MENU_LANG_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updateLang = (next) => {
    const normalized = setMenuLanguage(next);
    setLangState(normalized);
  };

  return [lang, updateLang];
}

export function getMenuUi(lang = 'en') {
  return MENU_UI_STRINGS[normalizeMenuLanguage(lang)] || MENU_UI_STRINGS.en;
}

export function getLocalizedCategoryLabel(category = '', lang = 'en') {
  const raw = String(category || '').trim();
  if (!raw || normalizeMenuLanguage(lang) !== 'kn') return raw;
  const upper = raw.toUpperCase();
  if (CATEGORY_KANNADA_MAP[upper]) return CATEGORY_KANNADA_MAP[upper];
  // Match spacing variations like DOSA/ROTI vs DOSA / ROTI
  const normalizedSlash = upper.replace(/\s*\/\s*/g, ' / ').replace(/\s*&\s*/g, ' & ');
  return CATEGORY_KANNADA_MAP[normalizedSlash] || raw;
}

export function lookupKannadaDishName(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (DISH_KANNADA_MAP[lower]) return DISH_KANNADA_MAP[lower];

  // Support optional "HD " prefix cleanly
  if (lower.startsWith('hd ')) {
    const base = lower.slice(3).trim();
    if (DISH_KANNADA_MAP[base]) {
      return `ಎಚ್‌ಡಿ ${DISH_KANNADA_MAP[base]}`;
    }
  }
  return '';
}

export function getLocalizedDishName(dish, lang = 'en') {
  if (!dish) return '';
  if (normalizeMenuLanguage(lang) !== 'kn') return dish.name || '';
  if (dish.nameKn && String(dish.nameKn).trim()) {
    return String(dish.nameKn).trim();
  }
  return lookupKannadaDishName(dish.name) || dish.name || '';
}

export function getLocalizedDishDescription(dish, lang = 'en') {
  if (!dish) return '';
  if (normalizeMenuLanguage(lang) !== 'kn') return dish.description || '';
  if (dish.descriptionKn && String(dish.descriptionKn).trim()) {
    return String(dish.descriptionKn).trim();
  }
  return dish.description || '';
}

/**
 * Matches dish search in English (and Kannada when enabled for the outlet).
 */
export function matchesDishSearch(dish, query, includeKannada = true) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return true;
  if (!dish) return false;

  const enName = String(dish.name || '').toLowerCase();
  const enDesc = String(dish.description || '').toLowerCase();
  const enCat = String(dish.category || '').toLowerCase();
  if (enName.includes(q) || enDesc.includes(q) || enCat.includes(q)) {
    return true;
  }

  if (!includeKannada) return false;
  const knName = getLocalizedDishName(dish, 'kn').toLowerCase();
  const knCat = getLocalizedCategoryLabel(dish.category, 'kn').toLowerCase();
  return knName.includes(q) || knCat.includes(q);
}
