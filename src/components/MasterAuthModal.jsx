import React, { useState, useEffect, useRef } from 'react';
import { Lock, Unlock, Eye, EyeOff, X, AlertCircle } from 'lucide-react';

export default function MasterAuthModal({
  isOpen,
  companyName = 'Myfoodcart',
  companyLogo = '/myfoodcart-circle.jpg',
  expectedPassword = 'SyedDhanush@143',
  onSuccess,
  onCancel
}) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [shake, setShake] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setTimeout(() => inputRef.current?.focus(), 60);
  }, [isOpen]);

  const handleClose = () => {
    setPassword('');
    setShowPassword(false);
    setErrorMsg('');
    setIsUnlocked(false);
    onCancel();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!password) {
      setErrorMsg('Please enter the Master password.');
      setShake(true);
      setTimeout(() => setShake(false), 450);
      return;
    }

    if (password === expectedPassword) {
      setIsUnlocked(true);
      setErrorMsg('');
      setTimeout(() => {
        setPassword('');
        setIsUnlocked(false);
        onSuccess();
      }, 220);
    } else {
      setErrorMsg('Incorrect Master password. Please try again.');
      setShake(true);
      setTimeout(() => setShake(false), 450);
      setPassword('');
    }
  };

  const hasPasswordInput = password.trim().length > 0;

  if (!isOpen) return null;

  return (
    <div className="pin-modal-backdrop" onClick={handleClose} id="master-auth-backdrop">
      <form
        className={`pin-pad-card master-auth-card ${shake ? 'shake-animation' : ''}`}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="pin-header">
          <div className={`pin-lock-btn ${isUnlocked ? 'unlocked' : 'master-auth-emblem'}`}>
            {isUnlocked ? (
              <Unlock size={22} color="#4ADE80" />
            ) : (
              <img
                src={!companyLogo || companyLogo === '/myfoodcart-square.jpg' || companyLogo === '/hoas-logo.jpg' ? '/myfoodcart-circle.jpg' : companyLogo}
                alt={companyName}
                className="master-auth-logo-img"
              />
            )}
          </div>

          <button
            type="button"
            className="pin-close-btn"
            onClick={handleClose}
            title="Cancel"
            id="master-auth-close-btn"
          >
            <X size={20} />
          </button>
        </div>

        <div className="pin-title-block">
          <h3>{companyName} • Master Flow</h3>
          <p>Enter Owner Master Password to access all outlets & company reports</p>
        </div>

        <div className="master-password-field-wrap">
          <input
            ref={inputRef}
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            placeholder="Enter Master Password..."
            className="master-password-input"
            autoComplete="current-password"
            id="master-password-input"
          />
          <button
            type="button"
            className="master-eye-btn"
            onClick={() => setShowPassword(prev => !prev)}
            title={showPassword ? 'Hide password' : 'Show password'}
            id="master-password-toggle-btn"
          >
            {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>

        {errorMsg && (
          <div className="pin-status-message" style={{ minHeight: 'auto', marginBottom: '0.6rem' }}>
            <span className="pin-error-text">
              <AlertCircle size={14} /> {errorMsg}
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={!hasPasswordInput}
          className={`btn-submit-unlock ${hasPasswordInput ? 'ready' : 'disabled'}`}
          style={{ marginTop: '0.25rem' }}
          id="master-unlock-submit-btn"
        >
          <Lock size={15} />
          <span>{isUnlocked ? 'Unlocking Master Flow...' : 'Unlock Master Flow'}</span>
        </button>

        <button
          type="button"
          className="btn-cancel-pin"
          onClick={handleClose}
        >
          Return to Outlet Menu
        </button>
      </form>
    </div>
  );
}
