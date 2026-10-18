import React, { useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { RESTAURANTS } from '../data/menuData';

export default function QRGenerator({ onOpenCustomerMenu }) {
  const canvasRef = useRef(null);
  const restaurant = RESTAURANTS[0];

  const qrTargetUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}?restaurant=${restaurant.id}`
    : `https://courtofcravings.com/?restaurant=${restaurant.id}`;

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
        <img src="/logo.png" alt="The Court Of Cravings" style={{ height: '55px', marginBottom: '0.5rem' }} />
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', color: '#231E1B' }}>
          {restaurant.name}
        </h3>
        <p style={{ fontSize: '0.85rem', color: '#D4B886', fontWeight: '700', marginBottom: '0.2rem' }}>
          {restaurant.branchName}
        </p>
        <p style={{ fontSize: '0.7rem', color: '#15803D', fontWeight: '800', letterSpacing: '0.08em', marginBottom: '1rem' }}>
          ● 100% PURE VEG CAFE
        </p>

        <div style={{ background: '#FFFFFF', padding: '0.65rem', borderRadius: '12px', border: '1.5px solid #E7E2DC', marginBottom: '1rem' }}>
          <canvas ref={canvasRef} />
        </div>

        <p style={{ fontSize: '0.8rem', color: '#78716C', marginBottom: '1.25rem' }}>
          Scan to browse menu & order on your phone. No app required!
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
