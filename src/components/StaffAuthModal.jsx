import React, { useState, useEffect, useRef } from 'react';
import { Lock, Unlock, X, Delete, AlertCircle, Sparkles, Check } from 'lucide-react';

const DEFAULT_PIN = '37004677';

function StaffAuthModalContent({
  onSuccess,
  onCancel,
  expectedPin = DEFAULT_PIN,
  acceptedPins = null,
  title = 'Kitchen & Staff Access',
  subtitle = 'The Court Of Cravings • Staff Portal',
  cancelLabel = 'Return to Customer Menu',
  submitLabel = ''
}) {
  const validPins = Array.isArray(acceptedPins) && acceptedPins.length > 0
    ? acceptedPins.filter(p => p && p.pin)
    : [{ pin: String(expectedPin || DEFAULT_PIN), role: 'admin' }];
  const pinLengths = validPins.map(p => String(p.pin).length);
  const pinLength = Math.max(1, ...pinLengths);
  const minPinLength = Math.min(...pinLengths);
  const [pin, setPin] = useState('');
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [shake, setShake] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);

  const matchedEntry = validPins.find(p => String(p.pin) === pin) || null;
  const isReady = Boolean(matchedEntry);

  const handleUnlockAttempt = () => {
    if (matchedEntry) {
      const resolvedRole = matchedEntry.role;
      setIsUnlocked(true);
      setHasError(false);
      setTimeout(() => {
        onSuccess(resolvedRole);
      }, 300);
    } else if (pin.length === 0) {
      const digitsDesc = minPinLength === pinLength ? `${pinLength}-digit` : `${minPinLength}-${pinLength} digit`;
      setErrorMessage(`Please enter the ${digitsDesc} passcode first`);
      setHasError(true);
      setShake(true);
      setTimeout(() => setShake(false), 500);
    } else if (pin.length < minPinLength) {
      setErrorMessage(`Passcode must be at least ${minPinLength} digits`);
      setHasError(true);
      setShake(true);
      setTimeout(() => setShake(false), 500);
    } else {
      setErrorMessage('Incorrect passcode. Please try again.');
      setHasError(true);
      setShake(true);
      setTimeout(() => setShake(false), 500);
      setPin('');
    }
  };

  const handleDigit = (digit) => {
    setPin(prev => {
      if (prev.length < pinLength) {
        return prev + digit;
      }
      return prev;
    });
    setHasError(false);
  };

  const handleDelete = () => {
    setPin(prev => prev.slice(0, -1));
    setHasError(false);
  };

  const handleClear = () => {
    setPin('');
    setHasError(false);
  };

  const keyActionsRef = useRef(null);

  useEffect(() => {
    keyActionsRef.current = {
      handleDigit,
      handleDelete,
      handleClear,
      handleUnlockAttempt,
      onCancel
    };
  });

  // Physical laptop / desktop keyboard event listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      const actions = keyActionsRef.current;
      if (!actions) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        actions.handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        actions.handleDelete();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        actions.onCancel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        actions.handleUnlockAttempt();
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        actions.handleClear();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="pin-modal-backdrop" onClick={onCancel}>
      <div 
        className={`pin-pad-card ${shake ? 'shake-animation' : ''}`} 
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Interactive Keylocker Button */}
        <div className="pin-header">
          <button 
            type="button"
            className={`pin-lock-btn ${isReady ? 'ready-to-unlock' : ''} ${isUnlocked ? 'unlocked' : ''}`}
            onClick={handleUnlockAttempt}
            title={isReady ? "Passcode correct! Click here to unlock" : "Click lock to submit passcode"}
            id="keylocker-unlock-btn"
          >
            {isUnlocked || isReady ? (
              <Unlock size={22} color={isUnlocked ? '#4ADE80' : '#D4B886'} />
            ) : (
              <Lock size={22} color="#D4B886" />
            )}
          </button>
          
          <button className="pin-close-btn" onClick={onCancel} title="Back to Menu">
            <X size={20} />
          </button>
        </div>

        <div className="pin-title-block">
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>

        {/* PIN Dot Indicator */}
        <div className="pin-dots-row">
          {Array.from({ length: pinLength }, (_, index) => (
            <div 
              key={index} 
              className={`pin-dot ${index < pin.length ? 'filled' : ''} ${hasError ? 'error' : ''} ${isReady ? 'ready' : ''}`}
            />
          ))}
        </div>

        {/* Error or Hint message */}
        <div className="pin-status-message">
          {hasError ? (
            <span className="pin-error-text">
              <AlertCircle size={14} /> {errorMessage || 'Incorrect passcode'}
            </span>
          ) : isReady ? (
            <span className="pin-ready-text">
              <Sparkles size={14} /> Passcode verified! Click Lock icon or Enter
            </span>
          ) : (
            <span className="pin-hint-text">
              Type on keyboard or tap keypad (Press Enter to submit)
            </span>
          )}
        </div>

        {/* Numeric Keypad Grid */}
        <div className="pin-keypad-grid">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
            <button
              key={num}
              type="button"
              className="pin-key-btn"
              onClick={() => handleDigit(num.toString())}
            >
              {num}
            </button>
          ))}
          
          <button type="button" className="pin-key-btn secondary-key" onClick={handleClear} title="Clear">
            C
          </button>

          <button 
            type="button"
            className="pin-key-btn" 
            onClick={() => handleDigit('0')}
          >
            0
          </button>

          <button 
            type="button"
            className="pin-key-btn secondary-key" 
            onClick={handleDelete}
            title="Backspace"
          >
            <Delete size={20} />
          </button>
        </div>

        {/* Dedicated Unlock / Submit Button */}
        <button 
          type="button"
          className={`btn-submit-unlock ${isReady ? 'ready' : ''}`}
          onClick={handleUnlockAttempt}
          id="btn-submit-passcode"
        >
          {isUnlocked ? (
            <>
              <Check size={18} />
              <span>Unlocking Dashboard...</span>
            </>
          ) : isReady ? (
            <>
              <Unlock size={18} />
              <span>{submitLabel || 'Click to Unlock (Enter ↵)'}</span>
            </>
          ) : (
            <>
              <Lock size={16} />
              <span>Unlock Portal (Enter ↵)</span>
            </>
          )}
        </button>

        {/* Cancel Button */}
        <button type="button" className="btn-cancel-pin" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}

export default function StaffAuthModal({ isOpen, ...props }) {
  if (!isOpen) return null;
  const resetKey = `${props.title || ''}-${props.expectedPin || ''}-${Array.isArray(props.acceptedPins) ? props.acceptedPins.map(p => p.pin).join(',') : ''}`;
  return <StaffAuthModalContent key={resetKey} {...props} />;
}
