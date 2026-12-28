import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Bluetooth, CheckCircle2, AlertCircle, Loader2, Banknote, Smartphone, Printer } from 'lucide-react';
import {
  printViaWebSerial,
  printViaWebBluetooth,
  printViaWindowsUsb,
  printViaWebUsb,
  printViaSystemDialog,
  checkWindowsBridgeHealth,
  printViaWindowsBridge,
  getSavedEpsonLanIp,
  isPersistentBleConnected,
  isPersistentUsbConnected,
  isWindowsDesktopApp,
  getSavedWindowsPrinter,
  getTransparentPrintLogoDataUrl,
  getReceiptTotalsSummary,
  getOrderSourceReceiptMeta
} from '../services/thermalPrinterService';
import { updateOrderPaymentMethod } from '../services/orderService';

function formatDateTime(dateStr) {
  if (!dateStr) return { date: 'N/A', time: 'N/A' };
  try {
    const d = new Date(dateStr);
    return {
      date: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      time: d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    };
  } catch {
    return { date: 'N/A', time: 'N/A' };
  }
}

export default function ReceiptModal({ order, restaurant, onClose, onOrderUpdated }) {
  const [btStatus, setBtStatus] = useState(null);
  const [btError, setBtError] = useState(null);
  const [btSuccess, setBtSuccess] = useState(false);
  const [isPrintingBt, setIsPrintingBt] = useState(false);
  const [paymentOverride, setPaymentOverride] = useState(null);
  const rawReceiptLogo = restaurant?.logo || restaurant?.logoWhite || '';
  const [transparentLogoUrl, setTransparentLogoUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!rawReceiptLogo) return () => { active = false; };
    getTransparentPrintLogoDataUrl(rawReceiptLogo).then((cleanUrl) => {
      if (active && cleanUrl) {
        setTransparentLogoUrl(cleanUrl);
      }
    });
    return () => {
      active = false;
    };
  }, [rawReceiptLogo]);

  useEffect(() => {
    if (!order) return;
    document.body.classList.add('receipt-open');
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('receipt-open');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [order, onClose]);

  if (!order) return null;

  const { date, time } = formatDateTime(order.createdAt);
  const { subtotal, discountAmount, discountLabel, finalTotal } = getReceiptTotalsSummary(order);
  const branchName = restaurant?.branchName || '';
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const activePayment = paymentOverride?.orderId === order.id
    ? paymentOverride.method
    : order.paymentMethod;
  const orderWithPayment = activePayment
    ? { ...order, paymentMethod: activePayment }
    : order;
  const sourceMeta = getOrderSourceReceiptMeta(orderWithPayment);

  const handleSelectPayment = (method) => {
    setPaymentOverride({ orderId: order.id, method });
    updateOrderPaymentMethod(order.id, method, restaurant?.id || order?.restaurantId || null);
    if (onOrderUpdated) {
      onOrderUpdated();
    }
  };

  const handleBluetoothPrint = async () => {
    setBtError(null);
    setBtSuccess(false);
    setIsPrintingBt(true);

    try {
      const winApp = isWindowsDesktopApp();
      const scope = sourceMeta.isDelivery ? 'delivery' : 'counter';
      let resultMsg = 'Receipt printed!';
      if (winApp && !isPersistentBleConnected() && (scope === 'counter' || getSavedWindowsPrinter(restaurant?.id, 'delivery'))) {
        const winResult = await printViaWindowsUsb(orderWithPayment, restaurant, (status) => {
          setBtStatus(status);
        });
        if (typeof winResult === 'string') {
          resultMsg = winResult;
        }
      } else if (isPersistentUsbConnected(scope) && !isPersistentBleConnected()) {
        const usbResult = await printViaWebUsb(orderWithPayment, restaurant, (status) => {
          setBtStatus(status);
        });
        if (typeof usbResult === 'string') {
          resultMsg = usbResult;
        }
      } else if (!isPersistentBleConnected() && !isAndroid && navigator.serial) {
        // Use Web Bluetooth on Android or whenever Auto-Print BLE is connected; reserve Web Serial for Desktop
        await printViaWebSerial(orderWithPayment, restaurant, (status) => {
          setBtStatus(status);
        });
      } else {
        const bleResult = await printViaWebBluetooth(orderWithPayment, restaurant, (status) => {
          setBtStatus(status);
        });
        if (typeof bleResult === 'string') {
          resultMsg = bleResult;
        }
      }

      setBtSuccess(true);
      setBtStatus(resultMsg);
      setTimeout(() => {
        setBtStatus(null);
        setBtSuccess(false);
      }, 5000);
    } catch (err) {
      console.warn('Seznik print issue:', err);
      if (err.name === 'NotFoundError' || err.message?.includes('User cancelled') || err.message?.includes('No port selected')) {
        setBtStatus(null);
      } else {
        setBtError(err.message || 'Could not connect to Seznik Veer.');
      }
    } finally {
      setIsPrintingBt(false);
    }
  };

  const handleSystemPrint = async () => {
    setBtError(null);
    setBtSuccess(false);
    setIsPrintingBt(true);
    try {
      const scope = sourceMeta.isDelivery ? 'delivery' : 'counter';
      let msg;
      if (isWindowsDesktopApp() && !isPersistentBleConnected()) {
        msg = await printViaWindowsUsb(orderWithPayment, restaurant, (status) => {
          setBtStatus(status);
        });
      }
      if (!msg && !isPersistentBleConnected()) {
        const bridge = await checkWindowsBridgeHealth(350);
        const savedLanIp = getSavedEpsonLanIp(restaurant?.id, scope);
        if (bridge?.ok && (bridge?.printer || savedLanIp)) {
          msg = await printViaWindowsBridge(orderWithPayment, restaurant, (status) => {
            setBtStatus(status);
          }, bridge.printer, savedLanIp);
        }
      }
      if (!msg && isPersistentUsbConnected(scope) && !isPersistentBleConnected()) {
        msg = await printViaWebUsb(orderWithPayment, restaurant, (status) => {
          setBtStatus(status);
        });
      }
      if (!msg && isPersistentBleConnected()) {
        msg = await printViaWebBluetooth(orderWithPayment, restaurant, (status) => {
          setBtStatus(status);
        });
      }
      if (!msg) {
        msg = await printViaSystemDialog(orderWithPayment, restaurant, (status) => {
          setBtStatus(status);
        });
      }
      setBtSuccess(true);
      setBtStatus(msg);
      setTimeout(() => {
        setBtStatus(null);
        setBtSuccess(false);
      }, 4500);
    } catch (err) {
      setBtStatus(null);
      setBtError(err?.message || 'Could not open system print dialog.');
    } finally {
      setIsPrintingBt(false);
    }
  };


  const modalContent = (
    <div className="receipt-modal-backdrop" onClick={onClose} id="receipt-modal-backdrop">
      <div className="receipt-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="receipt-modal-head">
          <button 
            onClick={onClose} 
            className="receipt-close-btn no-print"
            title="Close Receipt"
            id="close-receipt-modal-btn"
          >
            <X size={16} />
          </button>
          {restaurant?.printerHeaderImage || restaurant?.id === 'mysuru-express' ? (
            <div className="pos-printer-header-banner-wrap">
              <img
                src={restaurant?.printerHeaderImage || '/mysuru-express-printer-header.png'}
                alt={`${restaurant?.name || 'Mysuru Express'} Header`}
                className="pos-printer-header-banner"
              />
            </div>
          ) : (
            <div className="pos-bill-brand-head" style={{ marginBottom: '0.35rem' }}>
              {rawReceiptLogo && (
                <img
                  src={transparentLogoUrl || rawReceiptLogo}
                  alt={restaurant?.name || 'Restaurant Logo'}
                  className="pos-bill-logo-img"
                />
              )}
              <div className="pos-bill-brand-text">
                <h2 className="receipt-cafe-title">{(restaurant?.name || 'THE COURT OF CRAVINGS').toUpperCase()}</h2>
                <span className="receipt-veg-tag" style={{ margin: '0.15rem 0' }}>
                  🌿 {(restaurant?.tagline || '100% PURE VEGETARIAN').toUpperCase()}
                </span>
                {branchName && (!restaurant?.address || !restaurant.address.toLowerCase().includes(branchName.toLowerCase())) && (
                  <p className="receipt-cafe-meta">
                    {branchName}
                  </p>
                )}
                {restaurant?.address && (
                  <p className="receipt-cafe-meta" style={{ fontSize: '0.73rem' }}>
                    {restaurant.address}
                  </p>
                )}
              </div>
            </div>
          )}
          {restaurant?.gstin && (
            <p className="receipt-cafe-meta" style={{ fontSize: '0.72rem' }}>
              GSTIN: {restaurant.gstin}
            </p>
          )}
        </div>

        {/* Metadata Grid */}
        <div className="receipt-meta-grid">
          <div>
            <span>Token Number</span>
            <strong>{order.id}</strong>
          </div>
          <div>
            <span>Date & Time</span>
            <strong>{date} {time}</strong>
          </div>
          <div>
            <span>Billing Type</span>
            <strong
              style={sourceMeta.isDelivery ? {
                color: sourceMeta.platform === 'swiggy' ? '#C2410C' : '#B91C1C',
                fontWeight: 900
              } : undefined}
            >
              {sourceMeta.modalBillingType}
            </strong>
          </div>
          {sourceMeta.platformIdLabel && (
            <div>
              <span>Platform Order</span>
              <strong>{sourceMeta.platformIdLabel.replace(/^[^:]+:\s*/, '')}</strong>
            </div>
          )}
          <div>
            <span>Payment Status</span>
            <strong style={{
              color: sourceMeta.isDelivery
                ? (sourceMeta.platform === 'swiggy' ? '#C2410C' : '#B91C1C')
                : activePayment === 'cash'
                ? '#15803D'
                : activePayment === 'upi'
                ? '#1D4ED8'
                : '#B45309'
            }}>
              {sourceMeta.isDelivery
                ? sourceMeta.paymentLabel
                : activePayment === 'cash'
                ? 'CASH (OFFLINE)'
                : activePayment === 'upi'
                ? 'UPI (ONLINE)'
                : 'UNMARKED'}
            </strong>
          </div>
          {!sourceMeta.isDelivery && (
            <div className="receipt-payment-selector no-print" style={{ gridColumn: '1 / -1' }}>
              <span>Mark / Update Payment Mode</span>
              <div className="ticket-payment-btns" style={{ marginTop: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => handleSelectPayment('cash')}
                  className={`ticket-pay-btn cash ${activePayment === 'cash' ? 'active' : ''}`}
                  id="receipt-mark-cash-btn"
                >
                  <Banknote size={13} />
                  <span>Cash</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectPayment('upi')}
                  className={`ticket-pay-btn upi ${activePayment === 'upi' ? 'active' : ''}`}
                  id="receipt-mark-upi-btn"
                >
                  <Smartphone size={13} />
                  <span>UPI</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Itemized Table */}
        <table className="receipt-items-table">
          <thead>
            <tr>
              <th style={{ textAlign: 'left' }}>Item</th>
              <th style={{ textAlign: 'center' }}>Qty</th>
              <th style={{ textAlign: 'right' }}>Rate</th>
              <th style={{ textAlign: 'right' }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {(order.items || []).map((it, idx) => (
              <tr key={idx}>
                <td>
                  <strong style={{ color: 'var(--color-espresso)' }}>{it.name}</strong>
                </td>
                <td style={{ textAlign: 'center' }}>{it.quantity}</td>
                <td style={{ textAlign: 'right', color: '#78716C' }}>₹{it.price || 0}</td>
                <td style={{ textAlign: 'right', fontWeight: '700' }}>₹{(it.price || 0) * (it.quantity || 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Notes if any */}
        {order.notes && (
          <div style={{ padding: '0.65rem 1.5rem', background: '#FFFBEB', borderTop: '1px dashed #FDE68A', fontSize: '0.75rem', color: '#92400E' }}>
            <strong>Kitchen Note:</strong> {order.notes}
          </div>
        )}

        {/* Totals */}
        <div className="receipt-totals-area">
          <div className="receipt-total-row">
            <span style={{ color: '#78716C' }}>Subtotal</span>
            <strong>₹{subtotal}</strong>
          </div>
          {discountAmount > 0 && (
            <div className="receipt-total-row">
              <span style={{ color: '#15803D', fontWeight: 700 }}>{discountLabel.replace(/:$/, '')}</span>
              <strong style={{ color: '#15803D' }}>−₹{discountAmount}</strong>
            </div>
          )}
          <div className="receipt-total-row grand">
            <span>Total Bill Amount</span>
            <span style={{ color: 'var(--color-espresso)' }}>₹{finalTotal}</span>
          </div>
        </div>

        {/* Bluetooth Live Status / Feedback */}
        {btStatus && (
          <div className={`receipt-status-banner ${btSuccess ? 'success' : 'info'} no-print`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              {btSuccess ? <CheckCircle2 size={14} /> : <Loader2 size={14} className="spin-slow" />}
              <span>{btStatus}</span>
            </div>
          </div>
        )}

        {/* Bluetooth Error Banner */}
        {btError && (
          <div className="receipt-status-banner error no-print">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', width: '100%' }}>
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{btError}</span>
            </div>
          </div>
        )}

        {/* Actions Footer */}
        <div className="receipt-actions-footer no-print">
          {isWindowsDesktopApp() ? (
            <button
              type="button"
              onClick={handleBluetoothPrint}
              disabled={isPrintingBt}
              className="reports-action-btn rawbt"
              style={{ flex: 1, justifyContent: 'center' }}
              id="bluetooth-print-receipt-btn"
              title="Print receipt to your configured Counter Printer"
            >
              {isPrintingBt ? <Loader2 size={14} className="spin-slow" /> : <Printer size={14} />}
              <span>{isPrintingBt ? 'Printing...' : 'Print Receipt'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleSystemPrint}
                disabled={isPrintingBt}
                className="reports-action-btn rawbt"
                style={{ flex: 1, justifyContent: 'center' }}
                id="system-print-receipt-btn"
                title={
                  sourceMeta.isDelivery
                    ? 'Print slip to your separate Swiggy / Zomato printer'
                    : 'Print receipt to your Counter printer (EPSON)'
                }
              >
                <Printer size={14} />
                <span>{sourceMeta.isDelivery ? 'Delivery Print' : 'Print Receipt'}</span>
              </button>

              {isAndroid && (
                <button
                  onClick={handleBluetoothPrint}
                  disabled={isPrintingBt}
                  className="reports-action-btn bluetooth"
                  style={{ flex: 1, justifyContent: 'center' }}
                  id="bluetooth-print-receipt-btn"
                  title="Print via Bluetooth thermal printer"
                >
                  {isPrintingBt ? <Loader2 size={14} className="spin-slow" /> : <Bluetooth size={14} />}
                  <span>{isPrintingBt ? 'Printing...' : 'Bluetooth Print'}</span>
                </button>
              )}
            </>
          )}

          <button 
            onClick={onClose}
            className="reports-action-btn secondary"
            style={{ flex: 0.55, justifyContent: 'center' }}
            id="close-receipt-btn"
          >
            <span>Close</span>
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
