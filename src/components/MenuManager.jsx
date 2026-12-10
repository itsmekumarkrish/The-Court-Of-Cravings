import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Plus, Search, X, Pencil, Trash2, Upload, RefreshCw, Copy,
  Building2, CheckCircle2, Loader2, UtensilsCrossed, Lock
} from 'lucide-react';
import {
  DEFAULT_FOOD_IMAGE,
  getMenuOverrides,
  subscribeToMenuOverrides,
  syncMenuFromCloud,
  getEffectiveMenu,
  splitCategoriesIntoRows,
  saveMenuDish,
  toggleDishStock,
  deleteMenuDish,
  copyMenuToOutlet,
  compressImageToDataUrl
} from '../services/menuService';
import { PRIMARY_OUTLET, getOutletById, getOutlets } from '../services/outletService';
import CategoryIcon from './CategoryIcon';
import MenuLanguageToggle from './MenuLanguageToggle';
import StaffAuthModal from './StaffAuthModal';

const COPY_MENU_PIN = '1996';
import {
  useMenuLanguage,
  isKannadaSupportedOutlet,
  getMenuUi,
  getLocalizedCategoryLabel,
  getLocalizedDishName,
  lookupKannadaDishName,
  matchesDishSearch
} from '../utils/menuLanguage';

const CATEGORY_ICON_OPTIONS = [
  'default',
  'coffee',
  'burger',
  'sandwich',
  'noodles',
  'momo',
  'fries',
  'milkshake',
  'icecream',
  'cookie',
  'pasta',
  'pizza',
  'salad',
  'special'
];

export default function MenuManager({
  currentRestaurantId = 'court-diyanvi'
}) {
  const outlet = getOutletById(currentRestaurantId);
  const [overrides, setOverrides] = useState(() => getMenuOverrides());
  const [menuType, setMenuType] = useState('regular'); // 'regular' | 'hd'
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [statusBanner, setStatusBanner] = useState('');
  const [errorBanner, setErrorBanner] = useState('');

  // Modal Form State (Add / Edit Dish)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState(null);
  const [formName, setFormName] = useState('');
  const [formNameKn, setFormNameKn] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [preferredMenuLang] = useMenuLanguage();
  const supportsKannada = isKannadaSupportedOutlet(outlet?.id);
  const menuLang = supportsKannada ? preferredMenuLang : 'en';
  const ui = getMenuUi(menuLang);
  const [formDescription, setFormDescription] = useState('');
  const [formImage, setFormImage] = useState('');
  const [formCategoryMode, setFormCategoryMode] = useState('existing'); // 'existing' | 'new'
  const [formExistingCategory, setFormExistingCategory] = useState('');
  const [formNewCategory, setFormNewCategory] = useState('');
  const [formNewCategoryIcon, setFormNewCategoryIcon] = useState('🍽️');
  const [formOutOfStock, setFormOutOfStock] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [isCopyModalOpen, setIsCopyModalOpen] = useState(false);
  const [isCopyAuthModalOpen, setIsCopyAuthModalOpen] = useState(false);
  const [copySourceId, setCopySourceId] = useState(PRIMARY_OUTLET.id);
  const [isCopying, setIsCopying] = useState(false);
  const [copyError, setCopyError] = useState('');
  const fileInputRef = useRef(null);

  const otherOutlets = useMemo(() => {
    return getOutlets({ includeInactive: true }).filter(o => o.id !== outlet.id);
  }, [outlet.id]);

  useEffect(() => {
    const unsubscribe = subscribeToMenuOverrides((next) => {
      setOverrides(next);
    });
    return () => unsubscribe();
  }, []);

  const effectiveMenuType = outlet.hasCocHd && menuType === 'hd' ? 'hd' : 'regular';

  const effectiveMenu = useMemo(() => {
    return getEffectiveMenu(effectiveMenuType, {
      includeOutOfStock: true,
      overrides,
      outletId: outlet.id
    });
  }, [effectiveMenuType, overrides, outlet.id]);

  const filteredDishes = useMemo(() => {
    return effectiveMenu.allItems.filter(dish => {
      if (selectedCategory !== 'ALL' && dish.category !== selectedCategory) return false;
      if (searchQuery.trim() && !matchesDishSearch(dish, searchQuery, supportsKannada)) {
        return false;
      }
      return true;
    });
  }, [effectiveMenu.allItems, selectedCategory, searchQuery, supportsKannada]);

  const showToast = (msg) => {
    setErrorBanner('');
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(''), 3200);
  };

  const handleRefresh = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    const fresh = await syncMenuFromCloud();
    setOverrides(fresh);
    setTimeout(() => setIsSyncing(false), 450);
  };

  const handleSwitchMenuType = (nextType) => {
    setMenuType(nextType);
    setSelectedCategory('ALL');
    setSearchQuery('');
  };

  const openAddModal = () => {
    const firstCat = effectiveMenu.categories[0] || '';
    setEditingDish(null);
    setFormName('');
    setFormNameKn('');
    setFormPrice('');
    setFormDescription('');
    setFormImage('');
    setFormCategoryMode(firstCat ? 'existing' : 'new');
    setFormExistingCategory(selectedCategory !== 'ALL' ? selectedCategory : firstCat);
    setFormNewCategory('');
    setFormNewCategoryIcon('default');
    setFormOutOfStock(false);
    setModalError('');
    setIsModalOpen(true);
  };

  const openEditModal = (dish) => {
    setEditingDish(dish);
    setFormName(dish.name || '');
    setFormNameKn(dish.nameKn || '');
    setFormPrice(String(dish.price ?? ''));
    setFormDescription(dish.description || '');
    setFormImage(dish.image || '');
    setFormCategoryMode('existing');
    setFormExistingCategory(dish.category || effectiveMenu.categories[0] || '');
    setFormNewCategory('');
    setFormNewCategoryIcon(effectiveMenu.categoryIcons[dish.category] || 'default');
    setFormOutOfStock(Boolean(dish.outOfStock));
    setModalError('');
    setIsModalOpen(true);
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setModalError('');
    setIsProcessingPhoto(true);
    try {
      const compressedDataUrl = await compressImageToDataUrl(file);
      setFormImage(compressedDataUrl);
    } catch (err) {
      setModalError(err?.message || 'Could not load the selected photo.');
    } finally {
      setIsProcessingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveDish = async (e) => {
    e.preventDefault();
    setModalError('');
    const chosenCategory = formCategoryMode === 'new' ? formNewCategory : formExistingCategory;

    if (!formName.trim()) {
      setModalError('Please enter the food item name.');
      return;
    }
    if (!chosenCategory.trim()) {
      setModalError(
        formCategoryMode === 'new'
          ? 'Please enter a new category name.'
          : 'Please choose a category.'
      );
      return;
    }
    if (formPrice === '' || Number(formPrice) < 0 || Number.isNaN(Number(formPrice))) {
      setModalError('Please enter a valid price in ₹.');
      return;
    }

    setIsSaving(true);
    try {
      await saveMenuDish(effectiveMenuType, {
        id: editingDish?.id || null,
        isCustom: Boolean(editingDish?.isCustom),
        name: formName,
        nameKn: supportsKannada ? formNameKn : '',
        category: chosenCategory,
        categoryIcon: formCategoryMode === 'new' ? formNewCategoryIcon : (effectiveMenu.categoryIcons[chosenCategory] || 'default'),
        price: Number(formPrice),
        description: formDescription,
        image: formImage || editingDish?.image || DEFAULT_FOOD_IMAGE,
        outOfStock: formOutOfStock
      }, outlet.id);
      setIsModalOpen(false);
      showToast(editingDish ? `Updated "${formName.trim()}" across live menu & POS` : `Added "${formName.trim()}" to live menu & POS`);
    } catch (err) {
      setModalError(err?.message || 'Failed to save dish. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStock = async (dish) => {
    setErrorBanner('');
    try {
      await toggleDishStock(effectiveMenuType, dish, outlet.id);
      showToast(
        !dish.outOfStock
          ? `"${dish.name}" turned OFF (hidden from live menu & POS)`
          : `"${dish.name}" turned ON (live on menu & POS)`
      );
    } catch (err) {
      setErrorBanner(err?.message || 'Could not update stock status.');
    }
  };

  const handleDeleteDish = async (dish) => {
    if (!window.confirm(`Delete "${dish.name}" from ${effectiveMenuType === 'hd' ? 'COC HD Menu' : outlet.name}?`)) {
      return;
    }
    setErrorBanner('');
    try {
      await deleteMenuDish(effectiveMenuType, dish, outlet.id);
      showToast(`Deleted "${dish.name}" from live menu`);
    } catch (err) {
      setErrorBanner(err?.message || 'Could not delete dish.');
    }
  };

  return (
    <div className="reports-page-wrapper">
      {/* Top Toolbar Card */}
      <div className="reports-toolbar-card mm-toolbar-card no-print">
        <div className="mm-toolbar-top-row">
          <div>
            <h2 className="reports-headline">Menu Manager • {outlet.name}</h2>
            <p className="reports-subhead">
              Add, Edit, Pricing, Stock & Photos • Live Cloud Sync
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            className="reports-action-btn secondary"
            id="menu-manager-refresh-btn"
          >
            <RefreshCw size={13} className={isSyncing ? 'spin-icon' : ''} />
            <span>{isSyncing ? 'Syncing…' : 'Sync'}</span>
          </button>
        </div>

        <div className="mm-toolbar-controls">
          {outlet.hasCocHd && (
            <>
              <button
                type="button"
                onClick={() => handleSwitchMenuType('regular')}
                className={`reports-action-btn ${effectiveMenuType === 'regular' ? 'hd-active' : 'hd-toggle'}`}
                id="mm-tab-cafe"
              >
                <UtensilsCrossed size={13} />
                <span>Cafe Menu</span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchMenuType('hd')}
                className={`reports-action-btn ${effectiveMenuType === 'hd' ? 'hd-active' : 'hd-toggle'}`}
                id="mm-tab-hd"
              >
                <Building2 size={13} />
                <span>COC HD Menu</span>
              </button>
            </>
          )}

          {outlet.id !== PRIMARY_OUTLET.id && otherOutlets.length > 0 && (
            <button
              type="button"
              onClick={() => setIsCopyAuthModalOpen(true)}
              className="reports-action-btn secondary"
              id="menu-manager-copy-btn"
              title="Copy starter menu from another outlet (PIN required)"
            >
              <Lock size={12} />
              <span>Copy Menu</span>
            </button>
          )}

          <button
            type="button"
            onClick={openAddModal}
            className="btn-admin-nav primary mm-add-primary-btn"
            id="menu-manager-add-btn"
          >
            <Plus size={14} />
            <span>Add Food</span>
          </button>
        </div>
      </div>

      {/* Compact Single-Row Stats Strip */}
      <div className="mm-stats-bar">
        <div className="mm-stat-pill">
          <strong>{effectiveMenu.allItems.length}</strong>
          <span>DISHES</span>
        </div>
        <div className="mm-stat-pill">
          <strong>{effectiveMenu.categories.length}</strong>
          <span>CATEGORIES</span>
        </div>
        <div className="mm-stat-pill">
          <strong style={{ color: '#926E38' }}>{effectiveMenu.customCount}</strong>
          <span>CUSTOM</span>
        </div>
        <div className="mm-stat-pill">
          <strong style={{ color: effectiveMenu.outOfStockCount > 0 ? '#DC2626' : '#15803D' }}>
            {effectiveMenu.outOfStockCount}
          </strong>
          <span>OFF</span>
        </div>
      </div>

      {(statusBanner || errorBanner) && (
        <div className={`receipt-status-banner ${errorBanner ? 'error' : 'success'}`} style={{ margin: 0 }}>
          <span>{errorBanner || statusBanner}</span>
        </div>
      )}

      {/* Search & 3-Row Category Filter Carousel */}
      <div className="pos-menu-controls">
        <div className="menu-search-row" style={{ maxWidth: '100%', marginBottom: '0.65rem' }}>
          <div className="search-box">
            <Search className="search-icon-left" size={16} />
            <input
              type="text"
              placeholder={effectiveMenuType === 'hd' ? ui.searchHd : ui.searchDishes}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              id="mm-search-input"
            />
            {searchQuery && (
              <button type="button" className="search-clear-right" onClick={() => setSearchQuery('')}>
                <X size={12} />
              </button>
            )}
          </div>
          {supportsKannada && <MenuLanguageToggle idPrefix="mm" />}
        </div>

        <div className="category-carousel">
          {splitCategoriesIntoRows(effectiveMenu.categories).map((row, rowIdx) => (
            <div key={rowIdx} className="category-row">
              {row.map(cat => (
                <button
                  key={cat}
                  type="button"
                  className={`cat-pill ${selectedCategory === cat ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  <CategoryIcon category={cat} icon={effectiveMenu.categoryIcons[cat]} size={13} />
                  <span>
                    {cat === 'ALL'
                      ? `${getLocalizedCategoryLabel('ALL', menuLang)} (${effectiveMenu.allItems.length})`
                      : getLocalizedCategoryLabel(cat, menuLang)}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Dishes Grid */}
      {filteredDishes.length === 0 ? (
        <div className="report-box" style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#78716C' }}>
          <p style={{ margin: 0, fontWeight: '700', color: 'var(--color-espresso)' }}>
            {effectiveMenu.allItems.length === 0
              ? `No dishes added to ${outlet.name} yet.`
              : 'No dishes found for this filter.'}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.85rem' }}>
            {outlet.id !== PRIMARY_OUTLET.id && otherOutlets.length > 0 && effectiveMenu.allItems.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  setCopySourceId(otherOutlets[0].id);
                  setCopyError('');
                  setIsCopyModalOpen(true);
                }}
                className="reports-action-btn secondary"
                style={{ padding: '0.45rem 0.9rem' }}
              >
                <Copy size={13} />
                <span>Copy From Another Outlet</span>
              </button>
            )}
            <button
              type="button"
              onClick={openAddModal}
              className="btn-admin-nav primary"
              style={{ padding: '0.45rem 1rem' }}
            >
              <Plus size={14} />
              <span>Add New Food Item</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="mm-dishes-grid">
          {filteredDishes.map(dish => (
            <div key={dish.id} className={`mm-dish-card ${dish.outOfStock ? 'out-of-stock' : ''}`}>
              <div className="mm-dish-top">
                <img
                  src={dish.image || DEFAULT_FOOD_IMAGE}
                  alt={dish.name}
                  className="mm-dish-thumb"
                  loading="lazy"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = DEFAULT_FOOD_IMAGE;
                  }}
                />

                <div className="mm-dish-info">
                  <div className="mm-dish-title-price">
                    <h4 className="mm-dish-name">{getLocalizedDishName(dish, menuLang)}</h4>
                    <strong className="mm-dish-price">₹{dish.price}</strong>
                  </div>
                  <div className="mm-dish-badges">
                    <span className="mm-cat-chip">
                      <CategoryIcon category={dish.category} icon={effectiveMenu.categoryIcons[dish.category]} size={11} />
                      <span>{getLocalizedCategoryLabel(dish.category, menuLang)}</span>
                    </span>
                    {dish.isCustom && <span className="mm-tag custom">CUSTOM</span>}
                    {dish.isEdited && !dish.isCustom && <span className="mm-tag edited">EDITED</span>}
                    {dish.outOfStock && <span className="mm-tag oos">OFF • HIDDEN</span>}
                  </div>
                  {dish.description && <p className="mm-dish-desc">{dish.description}</p>}
                </div>
              </div>

              <div className="mm-dish-actions">
                <button
                  type="button"
                  role="switch"
                  aria-checked={!dish.outOfStock}
                  onClick={() => handleToggleStock(dish)}
                  className={`mm-toggle-switch ${dish.outOfStock ? 'off' : 'on'}`}
                  title={dish.outOfStock ? 'Turn ON to show this item on live menu & POS' : 'Turn OFF to hide this item from live menu & POS'}
                  id={`mm-toggle-${dish.id}`}
                >
                  <span className="mm-toggle-track" aria-hidden="true">
                    <span className="mm-toggle-thumb" />
                  </span>
                  <span className="mm-toggle-label">{dish.outOfStock ? 'OFF' : 'ON'}</span>
                </button>

                <div className="mm-crud-btns">
                  <button
                    type="button"
                    onClick={() => openEditModal(dish)}
                    className="mm-edit-btn"
                    title="Edit name, price, category, description or photo"
                    id={`mm-edit-${dish.id}`}
                  >
                    <Pencil size={13} />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteDish(dish)}
                    className="mm-delete-btn"
                    title="Delete food item"
                    id={`mm-delete-${dish.id}`}
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Food Modal */}
      {isModalOpen && (
        <div
          className="receipt-modal-backdrop"
          onClick={() => !isSaving && setIsModalOpen(false)}
          id="mm-modal-backdrop"
        >
          <form
            className="receipt-modal-card mm-form-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveDish}
          >
            <div className="receipt-modal-head">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                disabled={isSaving}
                className="receipt-close-btn"
                title="Close"
              >
                <X size={16} />
              </button>
              <h2 className="receipt-cafe-title">
                {editingDish ? 'EDIT FOOD ITEM' : 'ADD NEW FOOD'}
              </h2>
              <p className="receipt-cafe-meta">
                {menuType === 'hd' ? 'COC HD • Hotel Only Menu' : 'Regular Cafe & Counter POS Menu'}
              </p>
            </div>

            <div className="mm-modal-body">
              {modalError && (
                <div className="receipt-status-banner error" style={{ margin: 0 }}>
                  <span>{modalError}</span>
                </div>
              )}

              {/* Photo Preview & Upload Picker */}
              <div className="mm-photo-upload-row">
                <img
                  src={formImage || DEFAULT_FOOD_IMAGE}
                  alt="Dish Preview"
                  className="mm-photo-preview"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = DEFAULT_FOOD_IMAGE;
                  }}
                />
                <div className="mm-photo-upload-controls">
                  <span className="mm-field-label">Dish Photo</span>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.3rem' }}>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isProcessingPhoto}
                      className="reports-action-btn bluetooth"
                      id="mm-upload-photo-btn"
                    >
                      {isProcessingPhoto ? <Loader2 size={13} className="spin-slow" /> : <Upload size={13} />}
                      <span>{isProcessingPhoto ? 'Compressing...' : 'Upload Photo'}</span>
                    </button>
                    {formImage && (
                      <button
                        type="button"
                        onClick={() => setFormImage('')}
                        className="reports-action-btn secondary"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    style={{ display: 'none' }}
                    id="mm-photo-file-input"
                  />
                  <small style={{ color: '#78716C', fontSize: '0.67rem', marginTop: '0.25rem', display: 'block' }}>
                    Auto-resizes cleanly for fast mobile loading
                  </small>
                </div>
              </div>

              {/* Name & Price Row */}
              <div className="mm-form-grid-two">
                <div className="mm-field">
                  <label className="mm-field-label" htmlFor="mm-input-name">Food Name *</label>
                  <input
                    id="mm-input-name"
                    type="text"
                    className="mm-input"
                    placeholder="e.g. Cheese Corn Sandwich"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    required
                  />
                </div>

                <div className="mm-field">
                  <label className="mm-field-label" htmlFor="mm-input-price">Pricing (₹) *</label>
                  <input
                    id="mm-input-price"
                    type="number"
                    min="0"
                    step="1"
                    className="mm-input"
                    placeholder="e.g. 90"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Optional Kannada Display Name (Mysuru Express) */}
              {supportsKannada && (
                <div className="mm-field">
                  <label className="mm-field-label" htmlFor="mm-input-name-kn">
                    Kannada Name (ಕನ್ನಡ ಹೆಸರು • Optional)
                  </label>
                  <input
                    id="mm-input-name-kn"
                    type="text"
                    className="mm-input"
                    placeholder={lookupKannadaDishName(formName) || 'e.g. ಮಸಾಲಾ ದೋಸೆ'}
                    value={formNameKn}
                    onChange={(e) => setFormNameKn(e.target.value)}
                  />
                </div>
              )}

              {/* Category Toggle: Existing vs New Category */}
              <div className="mm-field">
                <span className="mm-field-label">Category *</span>
                <div className="mm-cat-mode-switch">
                  <button
                    type="button"
                    className={`mm-cat-mode-btn ${formCategoryMode === 'existing' ? 'active' : ''}`}
                    onClick={() => setFormCategoryMode('existing')}
                    id="mm-cat-mode-existing"
                  >
                    Existing Category
                  </button>
                  <button
                    type="button"
                    className={`mm-cat-mode-btn ${formCategoryMode === 'new' ? 'active' : ''}`}
                    onClick={() => setFormCategoryMode('new')}
                    id="mm-cat-mode-new"
                  >
                    + New Category
                  </button>
                </div>

                {formCategoryMode === 'existing' ? (
                  <select
                    id="mm-select-existing-cat"
                    className="mm-input"
                    value={formExistingCategory}
                    onChange={(e) => setFormExistingCategory(e.target.value)}
                  >
                    {effectiveMenu.categories.map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="mm-new-cat-box">
                    <input
                      id="mm-input-new-cat"
                      type="text"
                      className="mm-input"
                      placeholder="Type New Category (e.g. PASTA)"
                      value={formNewCategory}
                      onChange={(e) => setFormNewCategory(e.target.value)}
                    />
                    <div className="mm-icon-picker-row">
                      {CATEGORY_ICON_OPTIONS.map(icon => (
                        <button
                          key={icon}
                          type="button"
                          onClick={() => setFormNewCategoryIcon(icon)}
                          className={`mm-emoji-chip ${formNewCategoryIcon === icon ? 'active' : ''}`}
                        >
                          <CategoryIcon icon={icon} size={15} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Description */}
              <div className="mm-field">
                <label className="mm-field-label" htmlFor="mm-input-desc">Description</label>
                <textarea
                  id="mm-input-desc"
                  rows={2}
                  className="mm-input mm-textarea"
                  placeholder="Short description shown under the dish..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                />
              </div>

              {/* Stock Availability Checkbox */}
              <label className="mm-stock-checkbox-row">
                <input
                  type="checkbox"
                  checked={!formOutOfStock}
                  onChange={(e) => setFormOutOfStock(!e.target.checked)}
                  id="mm-checkbox-instock"
                />
                <span>Available / In Stock immediately on Customer Menu & Counter POS</span>
              </label>
            </div>

            <div className="mm-modal-footer">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                disabled={isSaving}
                className="reports-action-btn secondary"
                style={{ padding: '0.6rem 1rem' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving || isProcessingPhoto}
                className="btn-admin-nav primary"
                style={{ padding: '0.6rem 1.2rem', fontSize: '0.84rem' }}
                id="mm-save-dish-btn"
              >
                {isSaving ? <Loader2 size={14} className="spin-slow" /> : <CheckCircle2 size={14} />}
                <span>{isSaving ? 'Saving...' : editingDish ? 'Save Changes' : 'Save Food Item'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Copy Starter Menu Modal */}
      {isCopyModalOpen && (
        <div
          className="receipt-modal-backdrop no-print"
          onClick={() => !isCopying && setIsCopyModalOpen(false)}
          id="mm-copy-modal-backdrop"
        >
          <div
            className="receipt-modal-card mm-form-modal"
            style={{ maxWidth: '420px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="receipt-modal-head">
              <button
                type="button"
                onClick={() => setIsCopyModalOpen(false)}
                disabled={isCopying}
                className="receipt-close-btn"
                title="Close"
              >
                <X size={16} />
              </button>
              <h2 className="receipt-cafe-title">COPY STARTER MENU</h2>
              <p className="receipt-cafe-meta">Import categories & dishes into {outlet.name}</p>
            </div>

            <div className="mm-modal-body">
              {copyError && (
                <div className="receipt-status-banner error" style={{ margin: 0 }}>
                  <span>{copyError}</span>
                </div>
              )}

              <div className="mm-field">
                <label className="mm-field-label" htmlFor="mm-copy-source-select">
                  Copy Regular Menu From
                </label>
                <select
                  id="mm-copy-source-select"
                  className="mm-input"
                  value={copySourceId}
                  onChange={(e) => setCopySourceId(e.target.value)}
                >
                  {otherOutlets.map(src => (
                    <option key={src.id} value={src.id}>
                      {src.name}
                    </option>
                  ))}
                </select>
              </div>

              {effectiveMenu.allItems.length > 0 && (
                <p style={{ margin: 0, fontSize: '0.76rem', color: '#B45309', fontWeight: '600' }}>
                  Note: Copying replaces the current {effectiveMenu.allItems.length} dish(es) in {outlet.name}. You can edit prices or delete items anytime afterwards.
                </p>
              )}
            </div>

            <div className="mm-modal-footer">
              <button
                type="button"
                onClick={() => setIsCopyModalOpen(false)}
                disabled={isCopying}
                className="reports-action-btn secondary"
                style={{ padding: '0.6rem 1rem' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isCopying || !copySourceId}
                className="btn-admin-nav primary"
                style={{ padding: '0.6rem 1.2rem', fontSize: '0.84rem' }}
                id="mm-confirm-copy-btn"
                onClick={async () => {
                  setIsCopying(true);
                  setCopyError('');
                  try {
                    await copyMenuToOutlet(copySourceId, outlet.id);
                    const sourceOutlet = otherOutlets.find(o => o.id === copySourceId);
                    setIsCopyModalOpen(false);
                    setSelectedCategory('ALL');
                    showToast(`Copied starter menu from ${sourceOutlet?.name || 'selected outlet'} into ${outlet.name}`);
                  } catch (err) {
                    setCopyError(err?.message || 'Could not copy menu.');
                  } finally {
                    setIsCopying(false);
                  }
                }}
              >
                {isCopying ? <Loader2 size={14} className="spin-slow" /> : <Copy size={14} />}
                <span>{isCopying ? 'Copying...' : 'Copy Menu'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <StaffAuthModal
        isOpen={isCopyAuthModalOpen}
        expectedPin={COPY_MENU_PIN}
        title="Copy Menu Protected"
        subtitle={`Enter PIN to copy menu into ${outlet.name}`}
        cancelLabel="Cancel"
        submitLabel="Unlock Copy Menu"
        onSuccess={() => {
          setIsCopyAuthModalOpen(false);
          setCopySourceId(otherOutlets[0]?.id || PRIMARY_OUTLET.id);
          setCopyError('');
          setIsCopyModalOpen(true);
        }}
        onCancel={() => setIsCopyAuthModalOpen(false)}
      />
    </div>
  );
}
