import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft, Upload, Loader2, CheckCircle2, Lock, Eye, EyeOff,
  Copy, Check, Building2, ShieldCheck, Store
} from 'lucide-react';
import {
  PRIMARY_OUTLET,
  DEFAULT_TAKE_ORDER_PIN,
  getOutletById,
  subscribeToCompanyAndOutlets,
  updateOutlet
} from '../services/outletService';
import { compressImageToDataUrl } from '../services/menuService';

export default function OutletProfile({
  currentRestaurantId = PRIMARY_OUTLET.id,
  onBackToKitchen
}) {
  const [outlet, setOutlet] = useState(() => getOutletById(currentRestaurantId));
  const [name, setName] = useState(() => outlet.name || '');
  const [tagline, setTagline] = useState(() => outlet.tagline || '');
  const [branchName, setBranchName] = useState(() => outlet.branchName || '');
  const [phone, setPhone] = useState(() => outlet.phone || '');
  const [gstin, setGstin] = useState(() => outlet.gstin || '');
  const [address, setAddress] = useState(() => outlet.address || '');
  const [logo, setLogo] = useState(() => outlet.logo || '');

  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newCafePin, setNewCafePin] = useState('');
  const [newTakeOrderPin, setNewTakeOrderPin] = useState('');
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [showNewCafePin, setShowNewCafePin] = useState(false);
  const [showNewTakeOrderPin, setShowNewTakeOrderPin] = useState(false);

  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const logoInputRef = useRef(null);

  useEffect(() => {
    const unsub = subscribeToCompanyAndOutlets((nextOutlets) => {
      const matched = nextOutlets.find((o) => o.id === currentRestaurantId);
      if (matched) setOutlet(matched);
    });
    return () => unsub();
  }, [currentRestaurantId]);

  const shareUrl = (() => {
    if (typeof window === 'undefined') return '';
    const host = window.location.hostname.toLowerCase();
    const isHubHost = host.startsWith('myfoodcart-') || host.startsWith('hoas-') ||
      window.location.pathname.startsWith('/master') || window.location.pathname.startsWith('/u/');
    return isHubHost
      ? `${window.location.origin}/u/${encodeURIComponent(outlet.id)}/`
      : `${window.location.origin}/?outlet=${encodeURIComponent(outlet.id)}`;
  })();

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      window.prompt('Copy Customer Menu Link:', shareUrl);
    }
  };

  const handleLogoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setIsProcessingLogo(true);
    try {
      const compressed = await compressImageToDataUrl(file, 280, 0.82);
      setLogo(compressed);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not process uploaded logo.');
    } finally {
      setIsProcessingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!name.trim()) {
      setErrorMsg('Please enter an Outlet Name.');
      return;
    }

    const wantsCafePinChange = Boolean(newCafePin.trim());
    const wantsPosPinChange = Boolean(newTakeOrderPin.trim());
    let nextStaffPin = outlet.staffPin;
    let nextTakeOrderPin = outlet.takeOrderPin || DEFAULT_TAKE_ORDER_PIN;

    if (wantsCafePinChange || wantsPosPinChange) {
      if (currentPinInput.trim() !== String(outlet.staffPin || '')) {
        setErrorMsg('Current Cafe View PIN does not match.');
        return;
      }
      if (wantsCafePinChange) {
        const cleanCafe = newCafePin.replace(/\D/g, '');
        if (cleanCafe.length < 4 || cleanCafe.length > 8) {
          setErrorMsg('New Cafe View PIN must be 4 to 8 digits.');
          return;
        }
        nextStaffPin = cleanCafe;
      }
      if (wantsPosPinChange) {
        const cleanPos = newTakeOrderPin.replace(/\D/g, '');
        if (cleanPos.length < 4 || cleanPos.length > 8) {
          setErrorMsg('New Take Order PIN must be 4 to 8 digits.');
          return;
        }
        nextTakeOrderPin = cleanPos;
      }
    }

    setIsSaving(true);
    try {
      const updated = await updateOutlet(outlet.id, {
        name: name.trim(),
        tagline: tagline.trim() || 'Fresh Kitchen & Cafe',
        branchName: branchName.trim(),
        phone: phone.trim(),
        gstin: gstin.trim().toUpperCase(),
        address: address.trim(),
        logo,
        logoWhite: logo,
        staffPin: nextStaffPin,
        takeOrderPin: nextTakeOrderPin
      });
      setOutlet(updated);
      setCurrentPinInput('');
      setNewCafePin('');
      setNewTakeOrderPin('');
      setSuccessMsg(
        wantsCafePinChange || wantsPosPinChange
          ? 'Profile & new PIN passwords saved across all devices!'
          : 'Outlet profile details saved!'
      );
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not save profile changes.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="reports-page-wrapper">
      <div className="reports-toolbar-card mm-toolbar-card no-print">
        <div className="mm-toolbar-top-row">
          {onBackToKitchen ? (
            <button
              type="button"
              onClick={onBackToKitchen}
              className="reports-nav-back-pill"
              id="profile-back-kitchen-btn"
            >
              <ArrowLeft size={14} />
              <span>Kitchen</span>
            </button>
          ) : <div />}

          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: '800',
              padding: '0.28rem 0.65rem',
              borderRadius: '999px',
              background: outlet.isActive !== false ? '#DCFCE7' : '#FEF3C7',
              color: outlet.isActive !== false ? '#166534' : '#92400E'
            }}
          >
            {outlet.isActive !== false ? 'ACTIVE OUTLET' : 'PAUSED'}
          </span>
        </div>

        <div style={{ width: '100%' }}>
          <h2 className="reports-headline">Profile • {outlet.name}</h2>
          <p className="reports-subhead">
            Manage Outlet Details, Receipt Info, Take Order PIN &amp; Cafe View PIN
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="receipt-status-banner error" style={{ margin: 0 }}>
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="receipt-status-banner success" style={{ margin: 0 }}>
          <CheckCircle2 size={15} />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {/* 1. Branding & Business Details */}
        <div className="report-box" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--color-espresso)' }}>
            <Store size={17} color="#926E38" />
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: '800' }}>Outlet Details &amp; Branding</h3>
          </div>

          <div className="mm-photo-upload-row">
            {logo ? (
              <img src={logo} alt={name || outlet.name} className="mm-photo-preview" />
            ) : (
              <div className="outlet-monogram-badge large">
                {(name || outlet.name || 'OT').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="mm-photo-upload-controls">
              <span className="mm-field-label">Outlet Logo</span>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.3rem' }}>
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={isProcessingLogo}
                  className="reports-action-btn bluetooth"
                  id="profile-upload-logo-btn"
                >
                  {isProcessingLogo ? <Loader2 size={13} className="spin-slow" /> : <Upload size={13} />}
                  <span>{isProcessingLogo ? 'Processing...' : 'Change Logo'}</span>
                </button>
                {logo && !outlet.isPrimary && (
                  <button
                    type="button"
                    onClick={() => setLogo('')}
                    className="reports-action-btn secondary"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoChange}
                style={{ display: 'none' }}
              />
            </div>
          </div>

          <div className="mm-form-grid-two">
            <div className="mm-field">
              <label className="mm-field-label" htmlFor="profile-name-input">Outlet Name *</label>
              <input
                id="profile-name-input"
                type="text"
                className="mm-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="mm-field">
              <label className="mm-field-label" htmlFor="profile-tagline-input">Tagline / Subtitle</label>
              <input
                id="profile-tagline-input"
                type="text"
                className="mm-input"
                placeholder="e.g. 100% Pure Veg Cafe"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
              />
            </div>
          </div>

          <div className="mm-form-grid-two">
            <div className="mm-field">
              <label className="mm-field-label" htmlFor="profile-branch-input">Branch / Area Name</label>
              <input
                id="profile-branch-input"
                type="text"
                className="mm-input"
                placeholder="e.g. Indiranagar"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
              />
            </div>

            <div className="mm-field">
              <label className="mm-field-label" htmlFor="profile-phone-input">Contact Phone (Shown on Bills)</label>
              <input
                id="profile-phone-input"
                type="tel"
                className="mm-input"
                placeholder="e.g. +91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="mm-form-grid-two">
            <div className="mm-field">
              <label className="mm-field-label" htmlFor="profile-gstin-input">GSTIN (Optional • Shown on Bills)</label>
              <input
                id="profile-gstin-input"
                type="text"
                className="mm-input"
                placeholder="e.g. 29ABCDE1234F1Z5"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
              />
            </div>

            <div className="mm-field">
              <label className="mm-field-label" htmlFor="profile-address-input">Address (Optional • Shown on Bills)</label>
              <input
                id="profile-address-input"
                type="text"
                className="mm-input"
                placeholder="Shop No, Street, City"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* 2. Account Info (Read-Only) */}
        <div className="report-box" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--color-espresso)' }}>
            <Building2 size={17} color="#926E38" />
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: '800' }}>Account Info</h3>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.82rem' }}>
            <div>
              <span style={{ color: '#78716C' }}>Outlet ID: </span>
              <strong>{outlet.id}</strong>
            </div>
            <button
              type="button"
              onClick={handleCopyLink}
              className="reports-action-btn secondary"
              id="profile-copy-link-btn"
            >
              {copiedLink ? <Check size={13} color="#15803D" /> : <Copy size={13} />}
              <span>{copiedLink ? 'Copied Menu Link' : 'Copy Customer Menu Link'}</span>
            </button>
          </div>
          {shareUrl && (
            <div style={{ fontSize: '0.74rem', color: '#78716C', wordBreak: 'break-all' }}>
              {shareUrl}
            </div>
          )}
        </div>

        {/* 3. Change Passwords (PIN Security) */}
        <div className="report-box" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--color-espresso)' }}>
            <ShieldCheck size={17} color="#926E38" />
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: '800' }}>Change Passwords (PINs)</h3>
          </div>
          <p style={{ margin: 0, fontSize: '0.78rem', color: '#78716C' }}>
            Leave the new PIN fields blank if you only want to update outlet details. Current Cafe View PIN length: <strong>{String(outlet.staffPin || '').length} digits</strong> • Take Order PIN length: <strong>{String(outlet.takeOrderPin || DEFAULT_TAKE_ORDER_PIN).length} digits</strong>.
          </p>

          <div className="mm-field">
            <label className="mm-field-label" htmlFor="profile-current-pin-input">
              Current Cafe View PIN (Required only to change PINs)
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="profile-current-pin-input"
                type={showCurrentPin ? 'text' : 'password'}
                inputMode="numeric"
                className="mm-input"
                style={{ paddingRight: '2.5rem' }}
                placeholder="Enter current Cafe View PIN"
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
              />
              <button
                type="button"
                onClick={() => setShowCurrentPin((v) => !v)}
                style={{
                  position: 'absolute', right: '0.65rem', top: '50%', transform: 'translateY(-50%)',
                  background: 'transparent', border: 'none', color: '#78716C', cursor: 'pointer'
                }}
                aria-label={showCurrentPin ? 'Hide PIN' : 'Show PIN'}
              >
                {showCurrentPin ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="mm-form-grid-two">
            <div className="mm-field">
              <label className="mm-field-label" htmlFor="profile-new-cafe-pin-input">
                New Cafe View PIN (4–8 digits)
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="profile-new-cafe-pin-input"
                  type={showNewCafePin ? 'text' : 'password'}
                  inputMode="numeric"
                  className="mm-input"
                  style={{ paddingRight: '2.5rem' }}
                  placeholder="Optional (Kitchen & Admin)"
                  value={newCafePin}
                  onChange={(e) => setNewCafePin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                />
                <button
                  type="button"
                  onClick={() => setShowNewCafePin((v) => !v)}
                  style={{
                    position: 'absolute', right: '0.65rem', top: '50%', transform: 'translateY(-50%)',
                    background: 'transparent', border: 'none', color: '#78716C', cursor: 'pointer'
                  }}
                  aria-label={showNewCafePin ? 'Hide PIN' : 'Show PIN'}
                >
                  {showNewCafePin ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="mm-field">
              <label className="mm-field-label" htmlFor="profile-new-pos-pin-input">
                New Take Order PIN (4–8 digits)
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="profile-new-pos-pin-input"
                  type={showNewTakeOrderPin ? 'text' : 'password'}
                  inputMode="numeric"
                  className="mm-input"
                  style={{ paddingRight: '2.5rem' }}
                  placeholder="Optional (Counter POS)"
                  value={newTakeOrderPin}
                  onChange={(e) => setNewTakeOrderPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                />
                <button
                  type="button"
                  onClick={() => setShowNewTakeOrderPin((v) => !v)}
                  style={{
                    position: 'absolute', right: '0.65rem', top: '50%', transform: 'translateY(-50%)',
                    background: 'transparent', border: 'none', color: '#78716C', cursor: 'pointer'
                  }}
                  aria-label={showNewTakeOrderPin ? 'Hide PIN' : 'Show PIN'}
                >
                  {showNewTakeOrderPin ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            disabled={isSaving || isProcessingLogo}
            className="btn-admin-nav primary"
            style={{ padding: '0.7rem 1.4rem', fontSize: '0.9rem' }}
            id="profile-save-btn"
          >
            {isSaving ? <Loader2 size={15} className="spin-slow" /> : <Lock size={15} />}
            <span>{isSaving ? 'Saving Profile...' : 'Save Profile & Passwords'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
