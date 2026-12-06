import React from 'react';
import { Minus, Plus } from 'lucide-react';

const FALLBACK_DISH_IMG = '/images/food/court-diyanvi_the_court_of_cravings.jpg';

/**
 * Shared menu dish card supporting compact horizontal List view and photo-first Grid view.
 */
export default function MenuDishCard({
  dish,
  currency = '₹',
  qty = 0,
  onUpdateQuantity,
  viewMode = 'list',
  cardId,
  addButtonId,
  lazyImage = false
}) {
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
      <span>ADD</span>
    </button>
  ) : (
    <div className="stepper-row">
      <button type="button" onClick={() => onUpdateQuantity(dish.id, -1)} aria-label={`Decrease ${dish.name}`}>
        <Minus size={14} strokeWidth={2.75} />
      </button>
      <span className="stepper-val">{qty}</span>
      <button type="button" onClick={() => onUpdateQuantity(dish.id, 1)} aria-label={`Increase ${dish.name}`}>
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
            alt={dish.name}
            className="grid-card-thumb"
            loading={lazyImage ? 'lazy' : undefined}
            decoding="async"
            onError={handleImgError}
          />
        </div>

        <div className="grid-card-body">
          <div className="dish-title-row">
            <span className="veg-symbol" title="100% Pure Veg" />
            <h5 className="dish-item-title grid-card-title">{dish.name}</h5>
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
          <span className="veg-symbol" title="100% Pure Veg" />
          <h5 className="dish-item-title">{dish.name}</h5>
        </div>
        <p className="dish-item-desc">{dish.description}</p>
        <span className="dish-item-price">
          {currency}{dish.price}
        </span>
      </div>

      <div className="dish-item-media">
        <img
          src={dish.image || FALLBACK_DISH_IMG}
          alt={dish.name}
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
