import React, { useState, useMemo, useEffect, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { placeOrder } from '../services/orderService';
import { getOutlets, getOutletById, subscribeToCompanyAndOutlets } from '../services/outletService';
import {
  getMenuOverrides,
  subscribeToMenuOverrides,
  getEffectiveMenu,
  splitCategoriesIntoRows
} from '../services/menuService';
import StaffAuthModal from './StaffAuthModal';
import CategoryIcon from './CategoryIcon';
import MenuDishCard from './MenuDishCard';
import MenuViewToggle from './MenuViewToggle';
import MenuLanguageToggle from './MenuLanguageToggle';
import {
  useMenuLanguage,
  isKannadaSupportedOutlet,
  getMenuUi,
  getLocalizedCategoryLabel,
  getLocalizedDishName,
  matchesDishSearch
} from '../utils/menuLanguage';
import { Search, X, ArrowRight, CheckCircle2, ChefHat, Lock, Building2, Clock, ShoppingBag, Minus, Plus } from 'lucide-react';

const HD_AUTH_STORAGE_KEY = 'coc_hd_authenticated_v1';
const CUSTOMER_VIEW_MODE_KEY = 'coc_customer_menu_view_v1';
const HD_PIN = '3752';

export default function CustomerMenu({ restaurantId = 'court-diyanvi', onOpenStaffPortal, onOpenTakeOrder }) {
  const [menuOverrides, setMenuOverrides] = useState(() => getMenuOverrides());
  const [outlets, setOutlets] = useState(() => getOutlets({ includeInactive: true }));
  const [isHdAuthenticated, setIsHdAuthenticated] = useState(() => {
    return typeof window !== 'undefined' ? sessionStorage.getItem(HD_AUTH_STORAGE_KEY) === 'true' : false;
  });
  const [isHdMode, setIsHdMode] = useState(false);
  const [showHdAuthModal, setShowHdAuthModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedHdCategory, setSelectedHdCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window === 'undefined') return 'list';
    return localStorage.getItem(CUSTOMER_VIEW_MODE_KEY) === 'grid' ? 'grid' : 'list';
  });
  const handleSetViewMode = (mode) => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem(CUSTOMER_VIEW_MODE_KEY, mode);
    }
  };
  const [preferredMenuLang] = useMenuLanguage();
  const [cart, setCart] = useState({});
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);

  useEffect(() => {
    const unsubMenu = subscribeToMenuOverrides((next) => {
      setMenuOverrides(next);
    });
    const unsubOutlets = subscribeToCompanyAndOutlets((nextOutlets) => {
      setOutlets(nextOutlets);
    });
    return () => {
      unsubMenu();
      unsubOutlets();
    };
  }, []);

  const restaurant = useMemo(() => {
    return outlets.find(o => o.id === restaurantId) || getOutletById(restaurantId);
  }, [outlets, restaurantId]);

  const supportsKannada = isKannadaSupportedOutlet(restaurant?.id);
  const menuLang = supportsKannada ? preferredMenuLang : 'en';
  const ui = getMenuUi(menuLang);

  const effectiveMenu = useMemo(() => {
    const allowHd = Boolean(restaurant.hasCocHd) && isHdMode;
    return getEffectiveMenu(allowHd ? 'hd' : 'regular', {
      includeOutOfStock: false,
      overrides: menuOverrides,
      outletId: restaurant.id
    });
  }, [isHdMode, menuOverrides, restaurant.id, restaurant.hasCocHd]);

  const activeCategories = effectiveMenu.categories;
  const activeIcons = effectiveMenu.categoryIcons;
  const activeCategory = isHdMode ? selectedHdCategory : selectedCategory;

  const rawDishes = effectiveMenu.items;

  // Filter dishes by search and category (supports EN + ಕನ್ನಡ search)
  const filteredDishes = useMemo(() => {
    return rawDishes.filter(dish => {
      if (activeCategory !== 'ALL' && dish.category !== activeCategory) {
        return false;
      }
      if (searchQuery.trim() && !matchesDishSearch(dish, searchQuery, supportsKannada)) {
        return false;
      }
      return true;
    });
  }, [rawDishes, activeCategory, searchQuery, supportsKannada]);

  // Group dishes by category if "ALL" is selected
  const dishesByCategory = useMemo(() => {
    const groups = {};
    if (activeCategory === 'ALL') {
      activeCategories.forEach(cat => {
        const matching = filteredDishes.filter(d => d.category === cat);
        if (matching.length > 0) groups[cat] = matching;
      });
    } else {
      groups[activeCategory] = filteredDishes;
    }
    return groups;
  }, [filteredDishes, activeCategory, activeCategories]);

  const totalItemsCount = useMemo(() => {
    return Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  }, [cart]);

  const totalPrice = useMemo(() => {
    return Object.entries(cart).reduce((sum, [dishId, qty]) => {
      const dish = rawDishes.find(d => d.id === dishId);
      return sum + (dish ? dish.price * qty : 0);
    }, 0);
  }, [cart, rawDishes]);

  const updateQuantity = useCallback((dishId, delta) => {
    setCart(prev => {
      const current = prev[dishId] || 0;
      const next = current + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[dishId];
        return copy;
      }
      return { ...prev, [dishId]: next };
    });
  }, []);

  const handleConfirmOrder = () => {
    if (totalItemsCount === 0) return;

    const orderItems = Object.entries(cart).map(([dishId, quantity]) => {
      const dish = rawDishes.find(d => d.id === dishId);
      return {
        id: dishId,
        name: dish.name,
        price: dish.price,
        quantity
      };
    });

    const newOrder = placeOrder({
      restaurantId: restaurant.id,
      items: orderItems,
      totalAmount: totalPrice,
      orderType: isHdMode ? 'hd' : 'regular'
    });

    try {
      confetti({ particleCount: 70, spread: 50, origin: { y: 0.6 } });
    } catch {
      // Ignore
    }

    setPlacedOrder(newOrder);
    setCart({});
    setIsReviewOpen(false);
  };

  const handleOpenCocHd = () => {
    if (isHdAuthenticated) {
      setCart({});
      setSearchQuery('');
      setSelectedHdCategory('ALL');
      setIsHdMode(true);
    } else {
      setShowHdAuthModal(true);
    }
  };

  const handleHdAuthSuccess = () => {
    setIsHdAuthenticated(true);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(HD_AUTH_STORAGE_KEY, 'true');
    }
    setShowHdAuthModal(false);
    setCart({});
    setSearchQuery('');
    setSelectedHdCategory('ALL');
    setIsHdMode(true);
  };

  const handleExitHdMode = (lockAfterExit = false) => {
    setCart({});
    setSearchQuery('');
    setIsHdMode(false);
    setSelectedCategory('ALL');
    if (lockAfterExit) {
      setIsHdAuthenticated(false);
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(HD_AUTH_STORAGE_KEY);
      }
    }
  };

  return (
    <div>
      {/* 1. SINGLE UNIFIED CAFE HEADER */}
      <header className="menu-header-card">
        {/* Top Action Row: Quick Take Order (Left) & Cafe View (Right) */}
        <div className="header-top-actions">
          <button
            className="header-staff-pill take-order-pill"
            onClick={onOpenTakeOrder}
            title="Counter Take Order & Billing (Passcode Required)"
            id="header-take-order-btn"
          >
            <ShoppingBag size={13} />
            <span>{ui.takeOrder}</span>
            <Lock size={11} />
          </button>

          <button 
            className="header-staff-pill"
            onClick={onOpenStaffPortal}
            title="Cafe Staff & Kitchen Portal"
            id="header-staff-access-btn"
          >
            <ChefHat size={13} />
            <span>{ui.cafeView}</span>
            <Lock size={11} />
          </button>
        </div>

        {restaurant.logoWhite || restaurant.logo ? (
          <img
            src={restaurant.logoWhite || restaurant.logo}
            alt={restaurant.name}
            className="cafe-logo-main"
          />
        ) : (
          <div className="outlet-monogram-badge" style={{ margin: '0 auto 0.5rem' }}>
            {restaurant.name.slice(0, 2).toUpperCase()}
          </div>
        )}
        <h2 className="cafe-name-title">{restaurant.name}</h2>
        {restaurant.branchName && (
          <p style={{ fontSize: '0.85rem', color: '#D4B886', fontWeight: '700', marginTop: '0.2rem', letterSpacing: '0.04em' }}>
            {restaurant.branchName}
          </p>
        )}
        
        <div className="pure-veg-badge">
          <span className="pure-veg-dot"></span>
          <span>{(restaurant.tagline || '100% PURE VEG CAFE').toUpperCase()}</span>
        </div>
      </header>

      {/* 2. PAUSED OUTLET OR ORDER PLACED SCREEN */}
      {restaurant.isActive === false ? (
        <div className="success-container" id="outlet-paused-banner">
          <div className="token-card" style={{ padding: '1.75rem 1.25rem' }}>
            <Clock size={42} color="#B45309" style={{ margin: '0 auto 0.6rem' }} />
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', marginBottom: '0.35rem' }}>
              Ordering Currently Paused
            </h3>
            <p className="token-note" style={{ maxWidth: '340px', margin: '0 auto' }}>
              {restaurant.name} is temporarily not accepting online/QR orders right now. Please check with the counter or try again shortly.
            </p>
          </div>
        </div>
      ) : placedOrder ? (
        <div className="success-container">
          <div className="token-card">
            <CheckCircle2 size={44} color="#15803D" style={{ margin: '0 auto 0.5rem' }} />
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem' }}>
              {placedOrder.orderType === 'hd' ? 'COC HD Order Recorded!' : 'Order Confirmed!'}
            </h3>
            <p className="token-note">
              {placedOrder.orderType === 'hd'
                ? 'Saved directly to COC HD Hotel Activity Reports'
                : `Your order has been sent to ${restaurant.name} Kitchen`}
            </p>
            
            <div style={{ margin: '1.25rem 0' }}>
              <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#78716C', fontWeight: '800' }}>
                {placedOrder.orderType === 'hd' ? 'COC HD REFERENCE' : 'YOUR TOKEN NUMBER'}
              </span>
              <div className="token-number">{placedOrder.id}</div>
            </div>

            <div style={{ textAlign: 'left', borderTop: '1px dashed #E7E2DC', paddingTop: '0.75rem', marginTop: '0.75rem' }}>
              {placedOrder.items.map(item => (
                <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '0.35rem' }}>
                  <span>{item.quantity}x {item.name}</span>
                  <strong>{restaurant.currency}{item.price * item.quantity}</strong>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #E7E2DC', paddingTop: '0.5rem', marginTop: '0.5rem', fontWeight: '800' }}>
                <span>Total Amount:</span>
                <span>{restaurant.currency}{placedOrder.totalAmount}</span>
              </div>
            </div>

            <p style={{ fontSize: '0.75rem', color: '#15803D', fontWeight: '700', marginTop: '1rem' }}>
              {placedOrder.orderType === 'hd'
                ? '🏨 View this order anytime inside Reports → COC HD'
                : `🔔 Please collect your food at the counter when Token ${placedOrder.id} is called!`}
            </p>
          </div>

          <button 
            className="btn-confirm-action"
            onClick={() => setPlacedOrder(null)}
          >
            Order More Items
          </button>
        </div>
      ) : (
        <>
          {/* 3. STICKY SEARCH & CATEGORY FILTERS */}
          <div className="sticky-controls">
            {isHdMode && (
              <div className="hd-mode-banner">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Building2 size={14} color="#D4B886" />
                  <span>COC HD • HOTEL ONLY MENU</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="hd-banner-btn"
                    onClick={() => handleExitHdMode(false)}
                    title="Switch back to Regular Cafe Menu"
                  >
                    Regular Menu
                  </button>
                  <button
                    type="button"
                    className="hd-banner-btn lock"
                    onClick={() => handleExitHdMode(true)}
                    title="Lock COC HD and return to customer menu"
                    id="lock-coc-hd-btn"
                  >
                    <Lock size={11} />
                    <span>Lock</span>
                  </button>
                </div>
              </div>
            )}

            {/* Search Bar, Language & View Switch */}
            <div className="menu-search-row">
              <div className="search-box">
                <Search className="search-icon-left" size={16} />
                <input
                  id="menu-search-input"
                  type="text"
                  placeholder={
                    isHdMode
                      ? ui.searchHd
                      : restaurant.hasCocHd
                        ? ui.searchCocDishes
                        : ui.searchDishes
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    className="search-clear-right"
                    onClick={() => setSearchQuery('')}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <div className="menu-row-switches">
                {supportsKannada && <MenuLanguageToggle idPrefix="customer" />}
                <MenuViewToggle viewMode={viewMode} onChange={handleSetViewMode} idPrefix="customer" />
              </div>
            </div>

            {/* Dynamic Category Filters */}
            {!isHdMode ? (
              <div className="category-carousel">
                {splitCategoriesIntoRows(activeCategories, restaurant.hasCocHd ? ['__COC_HD__'] : []).map((row, rowIdx) => (
                  <div key={rowIdx} className="category-row">
                    {row.map(category => {
                      if (category === '__COC_HD__') {
                        return (
                          <button
                            key="__COC_HD__"
                            className="cat-pill"
                            onClick={handleOpenCocHd}
                            id="coc-hd-menu-btn"
                            title="Open Hotel-Only COC HD Menu (Passcode Required)"
                          >
                            {isHdAuthenticated ? <Building2 size={12} /> : <Lock size={11} />}
                            <span>COC HD</span>
                          </button>
                        );
                      }
                      return (
                        <button
                          key={category}
                          className={`cat-pill ${selectedCategory === category ? 'active' : ''}`}
                          onClick={() => setSelectedCategory(category)}
                        >
                          <CategoryIcon category={category} icon={activeIcons[category]} size={13} />
                          <span>{getLocalizedCategoryLabel(category, menuLang)}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            ) : (
              <div className="category-carousel">
                {splitCategoriesIntoRows(activeCategories).map((row, rowIdx) => (
                  <div key={rowIdx} className="category-row">
                    {row.map(category => (
                      <button
                        key={category}
                        className={`cat-pill ${selectedHdCategory === category ? 'active' : ''}`}
                        onClick={() => setSelectedHdCategory(category)}
                      >
                        <CategoryIcon category={category} icon={category === 'ALL' ? 'hotel' : activeIcons[category]} size={13} />
                        <span>{getLocalizedCategoryLabel(category, menuLang)}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. DISH LIST */}
          <main className="dish-list">
            {rawDishes.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1.25rem', color: '#78716C' }}>
                <p style={{ fontWeight: '700', color: 'var(--color-espresso)', marginBottom: '0.35rem' }}>
                  {ui.menuComingSoon}
                </p>
                <p style={{ fontSize: '0.84rem', margin: 0 }}>
                  Fresh dishes for {restaurant.name} are being added. Please check back shortly.
                </p>
              </div>
            ) : Object.keys(dishesByCategory).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#78716C' }}>
                <p>{ui.noDishesFound}{searchQuery ? ` "${searchQuery}"` : ''}.</p>
                <button 
                  style={{ marginTop: '0.5rem', color: '#C5A880', fontWeight: '700' }}
                  onClick={() => {
                    setSearchQuery('');
                    if (isHdMode) setSelectedHdCategory('ALL');
                    else setSelectedCategory('ALL');
                  }}
                >
                  {ui.resetSearch}
                </button>
              </div>
            ) : (
              Object.entries(dishesByCategory).map(([category, dishes]) => (
                <div key={category}>
                  <h4 className="category-group-title">
                    <CategoryIcon category={category} icon={activeIcons[category]} size={16} />
                    <span>{getLocalizedCategoryLabel(category, menuLang)}</span>
                  </h4>

                  <div className={`category-dishes-grid ${viewMode === 'grid' ? 'grid-mode' : ''}`}>
                    {dishes.map(dish => (
                      <MenuDishCard
                        key={dish.id}
                        dish={dish}
                        currency={restaurant.currency}
                        qty={cart[dish.id] || 0}
                        onUpdateQuantity={updateQuantity}
                        viewMode={viewMode}
                        cardId={`dish-${dish.id}`}
                        addButtonId={`add-btn-${dish.id}`}
                        language={menuLang}
                      />
                    ))}
                  </div>
                </div>
              ))
            )}
          </main>
        </>
      )}

      {/* 5. FLOATING BOTTOM CART BAR */}
      {restaurant.isActive !== false && totalItemsCount > 0 && !isReviewOpen && !placedOrder && (
        <div className="floating-cart-panel">
          <div className="cart-panel-summary">
            <span>{totalItemsCount} {totalItemsCount === 1 ? ui.inOrderSingle : ui.inOrderPlural}</span>
            <strong>{restaurant.currency}{totalPrice}</strong>
          </div>
          <button 
            className="btn-view-cart"
            onClick={() => setIsReviewOpen(true)}
            id="view-cart-btn"
          >
            <span>{ui.confirmOrder}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      )}

      {/* 6. CONFIRMATION BOTTOM SHEET */}
      {isReviewOpen && (
        <div className="modal-overlay" onClick={() => setIsReviewOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <h3>{ui.confirmYourOrder}</h3>
              <button onClick={() => setIsReviewOpen(false)} style={{ color: '#FFFFFF' }}>
                <X size={18} />
              </button>
            </div>

            <div className="sheet-body">
              {Object.entries(cart).map(([dishId, quantity]) => {
                const dish = rawDishes.find(d => d.id === dishId);
                if (!dish) return null;
                const displayName = getLocalizedDishName(dish, menuLang);
                return (
                  <div key={dishId} className="sheet-item-row">
                    <div>
                      <div className="sheet-item-title">{displayName}</div>
                      <span style={{ fontSize: '0.75rem', color: '#78716C' }}>
                        {restaurant.currency}{dish.price} {ui.each}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div className="stepper-row pos-cart-stepper">
                        <button type="button" onClick={() => updateQuantity(dishId, -1)} aria-label={`Decrease ${displayName}`}>
                          <Minus size={14} strokeWidth={2.75} />
                        </button>
                        <span className="stepper-val">{quantity}</span>
                        <button type="button" onClick={() => updateQuantity(dishId, 1)} aria-label={`Increase ${displayName}`}>
                          <Plus size={14} strokeWidth={2.75} />
                        </button>
                      </div>
                      <strong style={{ minWidth: '50px', textAlign: 'right', fontSize: '0.9rem' }}>
                        {restaurant.currency}{dish.price * quantity}
                      </strong>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="sheet-foot">
              <div className="bill-total-row">
                <span>{ui.totalToPay}</span>
                <span style={{ color: '#15803D' }}>{restaurant.currency}{totalPrice}</span>
              </div>

              <button 
                className="btn-confirm-action"
                onClick={handleConfirmOrder}
                id="confirm-order-btn"
              >
                <CheckCircle2 size={18} />
                <span>{isHdMode ? ui.confirmHdOrder : ui.confirmPlaceOrder}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COC HD Passcode Modal */}
      <StaffAuthModal
        isOpen={showHdAuthModal}
        expectedPin={HD_PIN}
        title="COC HD Hotel Access"
        subtitle="Hotel-Only Menu • Enter Passcode to Unlock"
        cancelLabel="Cancel"
        onSuccess={handleHdAuthSuccess}
        onCancel={() => setShowHdAuthModal(false)}
      />
    </div>
  );
}
