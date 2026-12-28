import React from 'react';
import { Minus, Plus } from 'lucide-react';
import {
  normalizeMenuLanguage,
  getMenuUi,
  getLocalizedDishName,
  getLocalizedDishDescription
} from '../utils/menuLanguage';

const FALLBACK_DISH_IMG = '/images/food/court-diyanvi_the_court_of_cravings.jpg';

/**
 * Shared menu dish card supporting compact horizontal List view and photo-first Grid view.
 */
function MenuDishCard({
  dish,
  currency = '₹',
  qty = 0,
  onUpdateQuantity,
  viewMode = 'list',
  cardId,
  addButtonId,
  lazyImage = false,
  language = 'en'
}) {
  const activeLang = normalizeMenuLanguage(language);
  const ui = getMenuUi(activeLang);
  const displayName = getLocalizedDishName(dish, activeLang);
  const displayDescription = getLocalizedDishDescription(dish, activeLang);
  const isGrid = viewMode === 'grid' || viewMode === 'grid-6' || viewMode === 'grid-8';

  const handleImgError = (e) => {
    e.target.onerror = null;
    e.target.src = FALLBACK_DISH_IMG;
  };

  const stepperControl = qty === 0 ? (
    <button
      type="button"
      className="btn-add-item"
      onClick={() => onUpdateQuantity(dish.id, 1)}
      id={addButtonId}
    >
      <Plus size={14} strokeWidth={2.75} />
      <span>{ui.add}</span>
    </button>
  ) : (
    <div className="stepper-row">
      <button type="button" onClick={() => onUpdateQuantity(dish.id, -1)} aria-label={`Decrease ${displayName}`}>
        <Minus size={14} strokeWidth={2.75} />
      </button>
      <span className="stepper-val">{qty}</span>
      <button type="button" onClick={() => onUpdateQuantity(dish.id, 1)} aria-label={`Increase ${displayName}`}>
        <Plus size={14} strokeWidth={2.75} />
      </button>
    </div>
  );

  if (isGrid) {
    return (
      <div className="dish-item-card grid-card" id={cardId}>
        <div className="grid-card-media">
          <img
            src={dish.image || FALLBACK_DISH_IMG}
            alt={displayName}
            className="grid-card-thumb"
            loading={lazyImage ? 'lazy' : undefined}
            decoding="async"
            onError={handleImgError}
          />
        </div>

        <div className="grid-card-body">
          <div className="dish-title-row">
            <span className="veg-symbol" title={ui.pureVeg} />
            <h5 className="dish-item-title grid-card-title">{displayName}</h5>
          </div>

          <div className="grid-card-footer">
            <span className="dish-item-price grid-card-price">
              {currency}{dish.price}
            </span>
            <div className="qty-stepper-box grid-stepper">
              {stepperControl}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="dish-item-card" id={cardId}>
      <div className="dish-item-details">
        <div className="dish-title-row">
          <span className="veg-symbol" title={ui.pureVeg} />
          <h5 className="dish-item-title">{displayName}</h5>
        </div>
        <p className="dish-item-desc">{displayDescription}</p>
        <span className="dish-item-price">
          {currency}{dish.price}
        </span>
      </div>

      <div className="dish-item-media">
        <img
          src={dish.image || FALLBACK_DISH_IMG}
          alt={displayName}
          className="dish-thumb"
          loading={lazyImage ? 'lazy' : undefined}
          decoding="async"
          onError={handleImgError}
        />
        <div className="qty-stepper-box">
          {stepperControl}
        </div>
      </div>
    </div>
  );
}

export default React.memo(MenuDishCard);
