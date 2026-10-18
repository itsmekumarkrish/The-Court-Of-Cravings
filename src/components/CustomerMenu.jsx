import React, { useState, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { CATEGORIES, CATEGORY_ICONS, RESTAURANTS, MENU_ITEMS } from '../data/menuData';
import { placeOrder } from '../services/orderService';
import { Search, X, ArrowRight, CheckCircle2, ChefHat, Lock } from 'lucide-react';

export default function CustomerMenu({ restaurantId = 'court-diyanvi', onOpenStaffPortal }) {
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState({});
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);

  const restaurant = useMemo(() => {
    return RESTAURANTS.find(r => r.id === restaurantId) || RESTAURANTS[0];
  }, [restaurantId]);

  const rawDishes = useMemo(() => {
    return MENU_ITEMS[restaurant.id] || [];
  }, [restaurant.id]);

  // Filter dishes by search and category
  const filteredDishes = useMemo(() => {
    return rawDishes.filter(dish => {
      if (selectedCategory !== 'ALL' && dish.category !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchesName = dish.name.toLowerCase().includes(query);
        const matchesDesc = dish.description.toLowerCase().includes(query);
        const matchesCategory = dish.category.toLowerCase().includes(query);
        if (!matchesName && !matchesDesc && !matchesCategory) return false;
      }
      return true;
    });
  }, [rawDishes, selectedCategory, searchQuery]);

  // Group dishes by category if "ALL" is selected
  const dishesByCategory = useMemo(() => {
    const groups = {};
    if (selectedCategory === 'ALL') {
      CATEGORIES.forEach(cat => {
        const matching = filteredDishes.filter(d => d.category === cat);
        if (matching.length > 0) groups[cat] = matching;
      });
    } else {
      groups[selectedCategory] = filteredDishes;
    }
    return groups;
  }, [filteredDishes, selectedCategory]);

  const totalItemsCount = useMemo(() => {
    return Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  }, [cart]);

  const totalPrice = useMemo(() => {
    return Object.entries(cart).reduce((sum, [dishId, qty]) => {
      const dish = rawDishes.find(d => d.id === dishId);
      return sum + (dish ? dish.price * qty : 0);
    }, 0);
  }, [cart, rawDishes]);

  const updateQuantity = (dishId, delta) => {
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
  };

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
      totalAmount: totalPrice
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

  return (
    <div>
      {/* 1. SINGLE UNIFIED CAFE HEADER */}
      <header className="menu-header-card">
        {/* Top Action Row: Quick Cafe View Button */}
        <div className="header-top-actions">
          <button 
            className="header-staff-pill"
            onClick={onOpenStaffPortal}
            title="Cafe Staff & Kitchen Portal"
            id="header-staff-access-btn"
          >
            <ChefHat size={13} />
            <span>Cafe View</span>
            <Lock size={11} />
          </button>
        </div>

        <img src="/logo-white.png" alt="The Court Of Cravings" className="cafe-logo-main" />
        <h2 className="cafe-name-title">{restaurant.name}</h2>
        <p style={{ fontSize: '0.85rem', color: '#D4B886', fontWeight: '700', marginTop: '0.2rem', letterSpacing: '0.04em' }}>
          {restaurant.branchName}
        </p>
        
        <div className="pure-veg-badge">
          <span className="pure-veg-dot"></span>
          <span>100% PURE VEG CAFE</span>
        </div>
      </header>

      {/* 2. ORDER PLACED SCREEN */}
      {placedOrder ? (
        <div className="success-container">
          <div className="token-card">
            <CheckCircle2 size={44} color="#15803D" style={{ margin: '0 auto 0.5rem' }} />
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem' }}>Order Confirmed!</h3>
            <p className="token-note">Your order has been sent to Diyanvi Hotel Kitchen</p>
            
            <div style={{ margin: '1.25rem 0' }}>
              <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#78716C', fontWeight: '800' }}>
                YOUR TOKEN NUMBER
              </span>
              <div className="token-number">#{placedOrder.id}</div>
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
              🔔 Please collect your food at the counter when Token #{placedOrder.id} is called!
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
          {/* 3. STICKY SEARCH & 12 CATEGORY FILTERS */}
          <div className="sticky-controls">
            {/* Search Bar */}
            <div className="search-box">
              <Search className="search-icon-left" size={16} />
              <input
                id="menu-search-input"
                type="text"
                placeholder="Search tea, burgers, chaats, maggi..."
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

            {/* 12 Category Filters Carousel */}
            <div className="category-carousel">
              <button
                className={`cat-pill ${selectedCategory === 'ALL' ? 'active' : ''}`}
                onClick={() => setSelectedCategory('ALL')}
              >
                <span>✨</span> ALL
              </button>
              {CATEGORIES.map(category => (
                <button
                  key={category}
                  className={`cat-pill ${selectedCategory === category ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(category)}
                >
                  <span>{CATEGORY_ICONS[category] || '🍽️'}</span>
                  <span>{category}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 4. DISH LIST */}
          <main className="dish-list">
            {Object.keys(dishesByCategory).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#78716C' }}>
                <p>No dishes found for "{searchQuery}".</p>
                <button 
                  style={{ marginTop: '0.5rem', color: '#C5A880', fontWeight: '700' }}
                  onClick={() => { setSearchQuery(''); setSelectedCategory('ALL'); }}
                >
                  Reset search
                </button>
              </div>
            ) : (
              Object.entries(dishesByCategory).map(([category, dishes]) => (
                <div key={category}>
                  <h4 className="category-group-title">
                    <span>{CATEGORY_ICONS[category] || '🍽️'}</span> {category}
                  </h4>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '0.6rem' }}>
                    {dishes.map(dish => {
                      const qty = cart[dish.id] || 0;
                      return (
                        <div key={dish.id} className="dish-item-card" id={`dish-${dish.id}`}>
                          <div className="dish-item-details">
                            <div>
                              <div className="dish-title-row">
                                <span className="veg-symbol" title="100% Pure Veg"></span>
                                <h5 className="dish-item-title">{dish.name}</h5>
                              </div>
                              <p className="dish-item-desc">{dish.description}</p>
                            </div>
                            <span className="dish-item-price">
                              {restaurant.currency}{dish.price}
                            </span>
                          </div>

                          <div className="dish-item-media">
                            <img 
                              src={dish.image} 
                              alt={dish.name} 
                              className="dish-thumb"
                              decoding="async"
                              onError={(e) => {
                                e.target.src = '/images/food/court-diyanvi_the_court_of_cravings.jpg';
                              }}
                            />
                            <div className="qty-stepper-box">
                              {qty === 0 ? (
                                <button 
                                  className="btn-add-item"
                                  onClick={() => updateQuantity(dish.id, 1)}
                                  id={`add-btn-${dish.id}`}
                                >
                                  + ADD
                                </button>
                              ) : (
                                <div className="stepper-row">
                                  <button onClick={() => updateQuantity(dish.id, -1)}>−</button>
                                  <span className="stepper-val">{qty}</span>
                                  <button onClick={() => updateQuantity(dish.id, 1)}>+</button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </main>
        </>
      )}

      {/* 5. FLOATING BOTTOM CART BAR */}
      {totalItemsCount > 0 && !isReviewOpen && !placedOrder && (
        <div className="floating-cart-panel">
          <div className="cart-panel-summary">
            <span>{totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'} in order</span>
            <strong>{restaurant.currency}{totalPrice}</strong>
          </div>
          <button 
            className="btn-view-cart"
            onClick={() => setIsReviewOpen(true)}
            id="view-cart-btn"
          >
            <span>Confirm Order</span>
            <ArrowRight size={16} />
          </button>
        </div>
      )}

      {/* 6. CONFIRMATION BOTTOM SHEET */}
      {isReviewOpen && (
        <div className="modal-overlay" onClick={() => setIsReviewOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <h3>Confirm Your Order</h3>
              <button onClick={() => setIsReviewOpen(false)} style={{ color: '#FFFFFF' }}>
                <X size={18} />
              </button>
            </div>

            <div className="sheet-body">
              {Object.entries(cart).map(([dishId, quantity]) => {
                const dish = rawDishes.find(d => d.id === dishId);
                if (!dish) return null;
                return (
                  <div key={dishId} className="sheet-item-row">
                    <div>
                      <div className="sheet-item-title">{dish.name}</div>
                      <span style={{ fontSize: '0.75rem', color: '#78716C' }}>
                        {restaurant.currency}{dish.price} each
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div className="stepper-row" style={{ width: '70px', height: '28px' }}>
                        <button onClick={() => updateQuantity(dishId, -1)}>−</button>
                        <span className="stepper-val">{quantity}</span>
                        <button onClick={() => updateQuantity(dishId, 1)}>+</button>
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
                <span>Total to Pay:</span>
                <span style={{ color: '#15803D' }}>{restaurant.currency}{totalPrice}</span>
              </div>

              <button 
                className="btn-confirm-action"
                onClick={handleConfirmOrder}
                id="confirm-order-btn"
              >
                <CheckCircle2 size={18} />
                <span>Confirm & Place Order</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
