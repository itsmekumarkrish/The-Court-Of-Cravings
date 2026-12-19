import React from 'react';

/**
 * Crisp inline SVG brand badge for Swiggy or Zomato so logos stay sharp
 * offline and across Windows/Mac/Android without relying on external URLs.
 */
export default function PlatformLogo({ platform = 'swiggy', size = 18, className = '' }) {
  const isZomato = String(platform || '').trim().toLowerCase() === 'zomato';

  if (isZomato) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`platform-brand-logo zomato ${className}`.trim()}
        style={{ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' }}
      >
        <rect x="1" y="1" width="22" height="22" rx="6" fill="#E23744" />
        <path
          d="M7.4 8.2H16.6L8.2 15.8H16.6"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`platform-brand-logo swiggy ${className}`.trim()}
      style={{ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' }}
    >
      <rect x="1" y="1" width="22" height="22" rx="6" fill="#FC8019" />
      <path
        d="M12 4.2C8.9 4.2 6.5 6.55 6.5 9.6C6.5 13.45 12 19.6 12 19.6C12 19.6 17.5 13.45 17.5 9.6C17.5 6.55 15.1 4.2 12 4.2Z"
        fill="#FFFFFF"
      />
      <path
        d="M14.1 8.4C13.6 8.05 12.9 7.85 12.05 7.85C10.8 7.85 9.95 8.45 9.95 9.35C9.95 10.25 10.75 10.65 11.95 10.9C13.05 11.12 13.45 11.4 13.45 11.9C13.45 12.42 12.95 12.8 12.05 12.8C11.3 12.8 10.65 12.55 10.1 12.15"
        stroke="#FC8019"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
