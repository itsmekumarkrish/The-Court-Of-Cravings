import React, { useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { getOutletById } from '../services/outletService';

export default function QRGenerator({
  currentRestaurantId = 'court-diyanvi',
  onOpenCustomerMenu
}) {
  const canvasRef = useRef(null);
  const restaurant = getOutletById(currentRestaurantId);

  const isHubHost = typeof window !== 'undefined' && (
    window.location.hostname.toLowerCase().startsWith('myfoodcart-') ||
    window.location.hostname.toLowerCase().startsWith('hoas-') ||
    window.location.pathname.startsWith('/u/') ||
    window.location.pathname.startsWith('/master')
  );

  const qrOrigin = typeof window !== 'undefined'
    ? ((window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
        ? 'https://myfoodcart-hub.vercel.app'
        : window.location.origin)
    : 'https://myfoodcart-hub.vercel.app';

  const qrTargetUrl = typeof window !== 'undefined'
    ? (isHubHost
        ? `${qrOrigin}/u/${encodeURIComponent(restaurant.id)}/`
        : restaurant.isPrimary
          ? `${qrOrigin}/`
          : `${qrOrigin}/?outlet=${encodeURIComponent(restaurant.id)}`)
    : `https://myfoodcart-hub.vercel.app/u/${encodeURIComponent(restaurant.id)}/`;

  useEffect(() => {
    if (canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, qrTargetUrl, {
        width: 190,
        margin: 1,
        color: {
          dark: '#231E1B',
          light: '#FFFFFF'
        }
      });
    }
  }, [qrTargetUrl]);

  return (
    <div className="qr-mobile-wrap">
      {/* QR Card */}
      <div className="qr-card-box">
        {restaurant.logo ? (
          <img
            src={restaurant.logo}
            alt={restaurant.name}
            style={{ height: '55px', width: 'auto', objectFit: 'contain', marginBottom: '0.5rem' }}
          />
        ) : (
          <div className="outlet-monogram-badge large" style={{ marginBottom: '0.5rem' }}>
            {restaurant.name.slice(0, 2).toUpperCase()}
          </div>
        )}
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', color: '#231E1B' }}>
          {restaurant.name}
        </h3>
        {restaurant.branchName && (
          <p style={{ fontSize: '0.85rem', color: '#D4B886', fontWeight: '700', marginBottom: '0.2rem' }}>
            {restaurant.branchName}
          </p>
        )}
        <p style={{ fontSize: '0.7rem', color: '#15803D', fontWeight: '800', letterSpacing: '0.08em', marginBottom: '1rem' }}>
          ● {(restaurant.tagline || 'FRESH CAFE & KITCHEN').toUpperCase()}
        </p>

        <div style={{ background: '#FFFFFF', padding: '0.65rem', borderRadius: '12px', border: '1.5px solid #E7E2DC', marginBottom: '1rem' }}>
          <canvas ref={canvasRef} />
        </div>

        <p style={{ fontSize: '0.8rem', color: '#78716C', marginBottom: '1.25rem' }}>
          Scan to browse {restaurant.name} menu & order on your phone. No app required!
        </p>

        <button
          className="btn-confirm-action"
          onClick={() => onOpenCustomerMenu(restaurant.id)}
          style={{ width: '100%', fontSize: '0.85rem', height: '42px' }}
        >
          Open Customer Menu
        </button>
      </div>
    </div>
  );
}
