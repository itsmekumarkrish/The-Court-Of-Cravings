import React, { useState } from 'react';
import { Lock, X, Delete, AlertCircle } from 'lucide-react';

const DEFAULT_PIN = '1234';

export default function StaffAuthModal({ isOpen, onSuccess, onCancel }) {
  const [pin, setPin] = useState('');
  const [hasError, setHasError] = useState(false);
  const [shake, setShake] = useState(false);

  const handleDigit = (digit) => {
    if (pin.length < 4) {
      const nextPin = pin + digit;
      setPin(nextPin);
      setHasError(false);

      if (nextPin.length === 4) {
        // Auto-check PIN
        if (nextPin === DEFAULT_PIN) {
          setTimeout(() => {
            onSuccess();
          }, 150);
        } else {
          setTimeout(() => {
            setHasError(true);
            setShake(true);
            setTimeout(() => setShake(false), 500);
            setPin('');
          }, 200);
        }
      }
    }
  };

  const handleDelete = () => {
    setPin(prev => prev.slice(0, -1));
    setHasError(false);
  };

  const handleClear = () => {
    setPin('');
    setHasError(false);
  };

  if (!isOpen) return null;

  return (
    <div className="pin-modal-backdrop" onClick={onCancel}>
      <div 
        className={`pin-pad-card ${shake ? 'shake-animation' : ''}`} 
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="pin-header">
          <div className="pin-lock-icon">
            <Lock size={22} color="#D4B886" />
          </div>
          <button className="pin-close-btn" onClick={onCancel} title="Back to Menu">
            <X size={20} />
          </button>
        </div>

        <div className="pin-title-block">
          <h3>Kitchen & Staff Access</h3>
          <p>The Court Of Cravings • Diyanvi Hotel</p>
        </div>

        {/* 4-Dot PIN Indicator */}
        <div className="pin-dots-row">
          {[0, 1, 2, 3].map(index => (
            <div 
              key={index} 
              className={`pin-dot ${index < pin.length ? 'filled' : ''} ${hasError ? 'error' : ''}`}
            />
          ))}
        </div>

        {/* Error or Hint message */}
        <div className="pin-status-message">
          {hasError ? (
            <span className="pin-error-text">
              <AlertCircle size={14} /> Incorrect PIN. Please try again.
            </span>
          ) : (
            <span className="pin-hint-text">
              Default Cafe Passcode: <strong>1234</strong>
            </span>
          )}
        </div>

        {/* Numeric Keypad Grid */}
        <div className="pin-keypad-grid">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
            <button
              key={num}
              className="pin-key-btn"
              onClick={() => handleDigit(num.toString())}
            >
              {num}
            </button>
          ))}
          
          <button className="pin-key-btn secondary-key" onClick={handleClear}>
            C
          </button>

          <button 
            className="pin-key-btn" 
            onClick={() => handleDigit('0')}
          >
            0
          </button>

          <button 
            className="pin-key-btn secondary-key" 
            onClick={handleDelete}
            title="Backspace"
          >
            <Delete size={20} />
          </button>
        </div>

        {/* Cancel Button */}
        <button className="btn-cancel-pin" onClick={onCancel}>
          Return to Customer Menu
        </button>
      </div>
    </div>
  );
}
