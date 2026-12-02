import React, { useState, useMemo, useEffect } from 'react';
import { placeOrder } from '../services/orderService';
import { getOutletById, subscribeToCompanyAndOutlets } from '../services/outletService';
import {
  getMenuOverrides,
  subscribeToMenuOverrides,
  getEffectiveMenu,
  splitCategoriesIntoRows
} from '../services/menuService';
import {
  printOrderAutomatically,
  connectPersistentBlePrinter,
  reconnectSavedBlePrinter,
  disconnectPersistentBlePrinter,
  isPersistentBleConnected
} from '../services/thermalPrinterService';
import ReceiptModal from './ReceiptModal';
import StaffAuthModal from './StaffAuthModal';
import CategoryIcon from './CategoryIcon';
import MenuDishCard from './MenuDishCard';
import MenuViewToggle from './MenuViewToggle';
import {
  Search, X, Banknote, Smartphone,
  Bluetooth, CheckCircle2, AlertCircle, Loader2, Trash2, Printer, Building2, Lock
} from 'lucide-react';

const HD_AUTH_STORAGE_KEY = 'coc_hd_authenticated_v1';
const POS_VIEW_MODE_KEY = 'coc_pos_menu_view_v1';
const HD_PIN = '3752';

const getPosAutoPrintStorageKey = (outletId) => `coc_pos_autoprint_v1_${outletId}`;

const readStoredAutoPrint = (outletId) => {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(getPosAutoPrintStorageKey(outletId)) === 'true';
};

export default function CafeOrderTaking({
  currentRestaurantId = 'court-diyanvi'
}) {
  const [menuOverrides, setMenuOverrides] = useState(() => getMenuOverrides());
  const [outletsVersion, setOutletsVersion] = useState(0);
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
    return localStorage.getItem(POS_VIEW_MODE_KEY) === 'grid' ? 'grid' : 'list';
  });
  const handleSetViewMode = (mode) => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem(POS_VIEW_MODE_KEY, mode);
    }
  };
  const [cart, setCart] = useState({});
  const [orderNotes, setOrderNotes] = useState('');

  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [billedOrder, setBilledOrder] = useState(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printStatus, setPrintStatus] = useState('');
  const [printError, setPrintError] = useState('');
  const [printSuccess, setPrintSuccess] = useState(false);
  const [didPrintReceipt, setDidPrintReceipt] = useState(false);
  const [receiptPreviewOrder, setReceiptPreviewOrder] = useState(null);
  const [bleReady, setBleReady] = useState(() => isPersistentBleConnected());
  const [autoPrintPref, setAutoPrintPref] = useState(() => ({
    outletId: currentRestaurantId,
    enabled: readStoredAutoPrint(currentRestaurantId)
  }));

  useEffect(() => {
    const unsubMenu = subscribeToMenuOverrides((next) => {
      setMenuOverrides(next);
    });
    const unsubOutlets = subscribeToCompanyAndOutlets(() => {
      setOutletsVersion(v => v + 1);
    });
    return () => {
      unsubMenu();
      unsubOutlets();
    };
  }, []);

  useEffect(() => {
    let active = true;
    reconnectSavedBlePrinter(() => setBleReady(false)).then(label => {
      if (active && label) {
        setBleReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const restaurant = useMemo(() => {
    void outletsVersion;
    return getOutletById(currentRestaurantId);
  }, [currentRestaurantId, outletsVersion]);

  const autoPrintEnabled =
    autoPrintPref.outletId === restaurant.id
      ? autoPrintPref.enabled
      : readStoredAutoPrint(restaurant.id);

  const handleToggleAutoPrint = () => {
    const next = !autoPrintEnabled;
    if (typeof window !== 'undefined') {
      localStorage.setItem(getPosAutoPrintStorageKey(restaurant.id), next ? 'true' : 'false');
    }
    setAutoPrintPref({ outletId: restaurant.id, enabled: next });
  };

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

  const filteredDishes = useMemo(() => {
    return rawDishes.filter(dish => {
      if (activeCategory !== 'ALL' && dish.category !== activeCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          dish.name.toLowerCase().includes(q) ||
          dish.description.toLowerCase().includes(q) ||
          dish.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rawDishes, activeCategory, searchQuery]);

  const dishesByCategory = useMemo(() => {
    const groups = {};
    if (activeCategory === 'ALL') {
      activeCategories.forEach(cat => {
        const matching = filteredDishes.filter(d => d.category === cat);
        if (matching.length > 0) groups[cat] = matching;
      });
    } else if (filteredDishes.length > 0) {
      groups[activeCategory] = filteredDishes;
    }
    return groups;
  }, [filteredDishes, activeCategory, activeCategories]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .map(([dishId, quantity]) => {
        const dish = rawDishes.find(d => d.id === dishId);
        if (!dish || quantity <= 0) return null;
        return {
          id: dish.id,
          name: dish.name,
          price: dish.price,
          quantity
        };
      })
      .filter(Boolean);
  }, [cart, rawDishes]);

  const totalItemsCount = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [cartItems]);

  const totalPrice = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }, [cartItems]);

  const updateQuantity = (dishId, delta) => {
    setCart(prev => {
      const next = (prev[dishId] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[dishId];
        return copy;
      }
      return { ...prev, [dishId]: next };
    });
  };

  const handleToggleBlePrinter = async () => {
    if (isPersistentBleConnected()) {
      disconnectPersistentBlePrinter();
      setBleReady(false);
      return;
    }
    try {
      setPrintError('');
      await connectPersistentBlePrinter(() => setBleReady(false));
      setBleReady(true);
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        setPrintError(err?.message || 'Could not pair Bluetooth printer.');
      }
    }
  };

  const triggerAutomaticPrint = async (order) => {
    setPrintError('');
    setPrintSuccess(false);
    setIsPrinting(true);
    setPrintStatus('Printing bill...');
    try {
      const msg = await printOrderAutomatically(order, restaurant, (status) => {
        setPrintStatus(status);
      });
      setBleReady(isPersistentBleConnected());
      setDidPrintReceipt(true);
      setPrintSuccess(true);
      setPrintStatus(typeof msg === 'string' ? msg : 'Bill printed!');
    } catch (err) {
      setBleReady(isPersistentBleConnected());
      if (err?.name === 'NotFoundError' || err?.message?.includes('User cancelled') || err?.message?.includes('No port selected')) {
        setPrintStatus('');
        setPrintError('Printer selection cancelled. Order is saved — tap Reprint below to print.');
      } else {
        setPrintStatus('');
        setPrintError(err?.message || 'Could not print automatically. Order is saved — tap View / Reprint.');
      }
    } finally {
      setIsPrinting(false);
    }
  };

  const handleOpenBillPrompt = () => {
    if (totalItemsCount === 0) return;
    setBilledOrder(null);
    setPrintStatus('');
    setPrintError('');
    setPrintSuccess(false);
    setDidPrintReceipt(false);
    setIsBillModalOpen(true);
  };

  const handleSelectPaymentAndPrint = async (paymentMethod) => {
    if (totalItemsCount === 0) return;

    const newOrder = placeOrder({
      restaurantId: restaurant.id,
      items: cartItems,
      totalAmount: totalPrice,
      notes: orderNotes,
      orderType: isHdMode ? 'hd' : 'regular',
      paymentMethod,
      status: 'completed',
      dismissedFromKitchen: true,
      orderSource: 'cafe-pos',
      skipKitchenAutoPrint: true
    });

    setBilledOrder(newOrder);
    setCart({});
    setOrderNotes('');

    if (autoPrintEnabled) {
      await triggerAutomaticPrint(newOrder);
    } else {
      setIsPrinting(false);
      setPrintError('');
      setDidPrintReceipt(false);
      setPrintSuccess(true);
      setPrintStatus('Order recorded as Done (Auto-Print OFF)');
    }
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

  const handleStartNextOrder = () => {
    setIsBillModalOpen(false);
    setBilledOrder(null);
    setPrintStatus('');
    setPrintError('');
    setPrintSuccess(false);
    setDidPrintReceipt(false);
  };

  return (
    <div className="pos-page-wrapper">
      {/* Clean White Counter POS Toolbar (No duplicate dark header or redundant nav buttons) */}
      <div className="reports-toolbar-card pos-toolbar-card">
        <div className="pos-toolbar-title-group">
          <h2 className="reports-headline">Counter Order Taking & Billing</h2>
          <p className="reports-subhead">
            {autoPrintEnabled
              ? 'Tap items → Bill → Choose Online or Cash → Auto-Print 58mm Receipt'
              : 'Tap items → Bill → Choose Online or Cash → Record Order Instantly (Auto-Print OFF)'}
          </p>
        </div>

        <div className="reports-toolbar-actions">
          <button
            type="button"
            role="switch"
            aria-checked={autoPrintEnabled}
            onClick={handleToggleAutoPrint}
            className={`reports-action-btn ${autoPrintEnabled ? 'rawbt' : 'secondary'}`}
            title={
              autoPrintEnabled
                ? 'Auto-Print is ON (bills print automatically after payment). Click to turn OFF.'
                : 'Auto-Print is OFF by default. Click to turn ON automatic receipt printing.'
            }
            id="pos-autoprint-toggle-btn"
          >
            <Printer size={13} />
            <span>{autoPrintEnabled ? 'Auto-Print: ON' : 'Auto-Print: OFF'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleBlePrinter}
            className={`reports-action-btn ${bleReady ? 'rawbt' : 'bluetooth'}`}
            title={bleReady ? 'Bluetooth BLE printer connected for instant silent print (click to disconnect)' : 'Pair Bluetooth thermal printer in advance'}
            id="pos-printer-connect-btn"
          >
            <Bluetooth size={13} />
            <span>{bleReady ? 'BLE Printer Ready' : 'Pair BLE Printer'}</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="pos-workspace">
        {/* Left: Search, 3-Row Categories & Dishes */}
        <div className="pos-menu-pane">
          <div className="pos-menu-controls">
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
                    title="Lock COC HD and return to regular counter menu"
                    id="pos-lock-coc-hd-btn"
                  >
                    <Lock size={11} />
                    <span>Lock</span>
                  </button>
                </div>
              </div>
            )}

            <div className="menu-search-row" style={{ maxWidth: '100%', marginBottom: '0.65rem' }}>
              <div className="search-box">
                <Search className="search-icon-left" size={16} />
                <input
                  id="pos-search-input"
                  type="text"
                  placeholder={
                    isHdMode
                      ? 'Search COC HD items...'
                      : restaurant.hasCocHd
                        ? 'Search tea, burgers, maggi, shakes...'
                        : 'Search dishes or categories...'
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button className="search-clear-right" onClick={() => setSearchQuery('')}>
                    <X size={12} />
                  </button>
                )}
              </div>
              <MenuViewToggle viewMode={viewMode} onChange={handleSetViewMode} idPrefix="pos" />
            </div>

            {!isHdMode ? (
              <div className="category-carousel">
                {splitCategoriesIntoRows(activeCategories, restaurant.hasCocHd ? ['__COC_HD__'] : []).map((row, rowIdx) => (
                  <div key={rowIdx} className="category-row">
                    {row.map(category => {
                      if (category === '__COC_HD__') {
                        return (
                          <button
                            key="__COC_HD__"
                            type="button"
                            className="cat-pill"
                            onClick={handleOpenCocHd}
                            id="pos-coc-hd-menu-btn"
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
                          type="button"
                          className={`cat-pill ${selectedCategory === category ? 'active' : ''}`}
                          onClick={() => setSelectedCategory(category)}
                        >
                          <CategoryIcon category={category} icon={activeIcons[category]} size={13} />
                          <span>{category}</span>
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
                        type="button"
                        className={`cat-pill ${selectedHdCategory === category ? 'active' : ''}`}
                        onClick={() => setSelectedHdCategory(category)}
                      >
                        <CategoryIcon category={category} icon={category === 'ALL' ? 'hotel' : activeIcons[category]} size={13} />
                        <span>{category}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pos-dishes-scroll">
            {Object.keys(dishesByCategory).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#78716C', background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--color-border)' }}>
                <p>No dishes found for "{searchQuery}".</p>
                <button
                  style={{ marginTop: '0.5rem', color: '#926E38', fontWeight: '700' }}
                  onClick={() => {
                    setSearchQuery('');
                    if (isHdMode) {
                      setSelectedHdCategory('ALL');
                    } else {
                      setSelectedCategory('ALL');
                    }
                  }}
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              Object.entries(dishesByCategory).map(([catName, dishes]) => (
                <div key={catName} style={{ marginBottom: '1rem' }}>
                  <div className="category-group-title" style={{ marginTop: 0 }}>
                    <CategoryIcon category={catName} icon={activeIcons[catName]} size={16} />
                    <span>{catName}</span>
                  </div>

                  <div className={`pos-dishes-grid ${viewMode === 'grid' ? 'grid-mode' : ''}`}>
                    {dishes.map(dish => (
                      <MenuDishCard
                        key={dish.id}
                        dish={dish}
                        currency={restaurant.currency}
                        qty={cart[dish.id] || 0}
                        onUpdateQuantity={updateQuantity}
                        viewMode={viewMode}
                        addButtonId={`pos-add-${dish.id}`}
                        lazyImage
                      />
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Sticky Counter Cart & Bill Panel (Desktop / Tablet) */}
        <aside className="pos-cart-pane">
          <div className="pos-cart-card">
            <div className="pos-cart-head">
              <div>
                <h3>Current Counter Bill</h3>
                <span>{totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'} selected</span>
              </div>
              {totalItemsCount > 0 && (
                <button
                  type="button"
                  className="pos-clear-cart-btn"
                  onClick={() => setCart({})}
                  title="Clear current counter cart"
                >
                  <Trash2 size={13} />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="pos-cart-items">
              {cartItems.length === 0 ? (
                <div className="pos-cart-empty">
                  <Printer size={28} color="#C5A880" />
                  <p>Tap <strong>+ ADD</strong> on any item to build a bill.</p>
                </div>
              ) : (
                cartItems.map(item => (
                  <div key={item.id} className="pos-cart-item-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="sheet-item-title">{item.name}</div>
                      <span style={{ fontSize: '0.72rem', color: '#78716C' }}>
                        {restaurant.currency}{item.price} each
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                      <div className="stepper-row" style={{ width: '68px', height: '26px' }}>
                        <button type="button" onClick={() => updateQuantity(item.id, -1)}>−</button>
                        <span className="stepper-val">{item.quantity}</span>
                        <button type="button" onClick={() => updateQuantity(item.id, 1)}>+</button>
                      </div>
                      <strong style={{ minWidth: '46px', textAlign: 'right', fontSize: '0.86rem' }}>
                        {restaurant.currency}{item.price * item.quantity}
                      </strong>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Kitchen Note */}
            <div className="pos-cart-options">
              <input
                type="text"
                className="pos-note-input"
                placeholder="Optional note (e.g. less sugar, parcel)..."
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
              />
            </div>

            <div className="pos-cart-foot">
              <div className="bill-total-row" style={{ marginBottom: '0.7rem' }}>
                <span>Total Amount</span>
                <span style={{ color: '#15803D', fontVariantNumeric: 'tabular-nums' }}>
                  {restaurant.currency}{totalPrice}
                </span>
              </div>

              <button
                type="button"
                className="btn-pos-bill"
                disabled={totalItemsCount === 0}
                onClick={handleOpenBillPrompt}
                id="pos-bill-btn"
              >
                <span>Bill{totalPrice > 0 ? ` • ${restaurant.currency}${totalPrice}` : ''}</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Floating Bill Bar */}
      {totalItemsCount > 0 && !isBillModalOpen && (
        <div className="floating-cart-panel pos-mobile-float-bar">
          <div className="cart-panel-summary">
            <span>{totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'} • {isHdMode ? 'COC HD' : 'Counter'}</span>
            <strong>{restaurant.currency}{totalPrice}</strong>
          </div>
          <button
            type="button"
            className="btn-view-cart"
            onClick={handleOpenBillPrompt}
            id="pos-mobile-bill-btn"
          >
            <span>Bill</span>
          </button>
        </div>
      )}

      {/* Bill Payment Prompt (Before Print) & Auto-Print Status Modal */}
      {isBillModalOpen && (
        <div
          className="receipt-modal-backdrop"
          onClick={() => {
            if (!isPrinting) handleStartNextOrder();
          }}
          id="pos-bill-modal-backdrop"
        >
          <div className="receipt-modal-card pos-payment-modal" onClick={(e) => e.stopPropagation()}>
            <div className="receipt-modal-head">
              <button
                type="button"
                onClick={handleStartNextOrder}
                disabled={isPrinting}
                className="receipt-close-btn"
                title="Close"
              >
                <X size={16} />
              </button>
              <h2 className="receipt-cafe-title">
                {billedOrder
                  ? `TOKEN #${billedOrder.id}`
                  : isHdMode
                  ? 'COC HD BILL'
                  : 'COUNTER BILL'}
              </h2>
              <p className="receipt-cafe-meta">
                {billedOrder
                  ? `${billedOrder.orderType === 'hd' ? 'COC HD • ' : 'Recorded • '}${billedOrder.paymentMethod === 'upi' ? 'ONLINE (UPI)' : 'CASH'}`
                  : autoPrintEnabled
                  ? 'Select Payment Method Before Printing'
                  : 'Select Payment Method to Complete Order'}
              </p>
            </div>

            {!billedOrder ? (
              <>
                {/* Itemized Summary Before Selecting Payment */}
                <div className="pos-modal-items-summary">
                  {cartItems.map(item => (
                    <div key={item.id} className="pos-modal-line">
                      <span>{item.quantity}× {item.name}</span>
                      <strong>{restaurant.currency}{item.price * item.quantity}</strong>
                    </div>
                  ))}
                  <div className="pos-modal-total">
                    <span>Total Bill Amount</span>
                    <strong className="pos-modal-total-amount">{restaurant.currency}{totalPrice}</strong>
                  </div>
                </div>

                <div className="pos-payment-choice-section">
                  <p className="pos-payment-prompt-label">
                    Select Payment Method
                  </p>
                  <div className="pos-payment-choice-grid">
                    <button
                      type="button"
                      className="pos-pay-choice-btn online"
                      onClick={() => handleSelectPaymentAndPrint('upi')}
                      id="pos-pay-online-btn"
                    >
                      <Smartphone size={20} />
                      <strong>Online</strong>
                      <span>UPI / QR</span>
                    </button>

                    <button
                      type="button"
                      className="pos-pay-choice-btn cash"
                      onClick={() => handleSelectPaymentAndPrint('cash')}
                      id="pos-pay-cash-btn"
                    >
                      <Banknote size={20} />
                      <strong>Cash</strong>
                      <span>Counter Cash</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="pos-modal-items-summary">
                  {billedOrder.items.map(item => (
                    <div key={item.id} className="pos-modal-line">
                      <span>{item.quantity}× {item.name}</span>
                      <strong>{restaurant.currency}{item.price * item.quantity}</strong>
                    </div>
                  ))}
                  <div className="pos-modal-total">
                    <span>Total Paid ({billedOrder.paymentMethod === 'upi' ? 'Online' : 'Cash'})</span>
                    <strong className="pos-modal-total-amount">{restaurant.currency}{billedOrder.totalAmount}</strong>
                  </div>
                </div>

                {printStatus && (
                  <div className={`receipt-status-banner ${printSuccess ? 'success' : 'info'}`} style={{ margin: '0.75rem 1.25rem 0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      {printSuccess ? <CheckCircle2 size={15} /> : <Loader2 size={15} className="spin-slow" />}
                      <span>{printStatus}</span>
                    </div>
                  </div>
                )}

                {printError && (
                  <div className="receipt-status-banner error" style={{ margin: '0.75rem 1.25rem 0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <AlertCircle size={15} style={{ flexShrink: 0 }} />
                      <span>{printError}</span>
                    </div>
                  </div>
                )}

                <div className="pos-receipt-footer">
                  <div className="pos-receipt-secondary-row">
                    <button
                      type="button"
                      onClick={() => triggerAutomaticPrint(billedOrder)}
                      disabled={isPrinting}
                      className="reports-action-btn bluetooth pos-footer-btn"
                      id="pos-reprint-btn"
                    >
                      {isPrinting ? <Loader2 size={14} className="spin-slow" /> : <Printer size={14} />}
                      <span>{isPrinting ? 'Printing...' : didPrintReceipt ? 'Reprint' : 'Print Bill'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReceiptPreviewOrder(billedOrder)}
                      className="reports-action-btn secondary pos-footer-btn"
                    >
                      <span>View Bill</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleStartNextOrder}
                    className="btn-pos-next-order"
                    id="pos-next-order-btn"
                  >
                    <span>Next Order</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {receiptPreviewOrder && (
        <ReceiptModal
          order={receiptPreviewOrder}
          restaurant={restaurant}
          onClose={() => setReceiptPreviewOrder(null)}
        />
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
