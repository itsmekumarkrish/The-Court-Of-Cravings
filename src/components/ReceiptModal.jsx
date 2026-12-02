import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Bluetooth, CheckCircle2, AlertCircle, Loader2, Banknote, Smartphone } from 'lucide-react';
import {
  printViaWebSerial,
  printViaWebBluetooth,
  isPersistentBleConnected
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
  const branchName = restaurant?.branchName || '';
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const activePayment = paymentOverride?.orderId === order.id
    ? paymentOverride.method
    : order.paymentMethod;
  const orderWithPayment = activePayment
    ? { ...order, paymentMethod: activePayment }
    : order;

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
      let resultMsg = 'Receipt printed to Seznik Veer!';
      // Use Web Bluetooth on Android or whenever Auto-Print BLE is connected; reserve Web Serial for Desktop
      if (!isPersistentBleConnected() && !isAndroid && navigator.serial) {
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
          <h2 className="receipt-cafe-title">{(restaurant?.name || 'THE COURT OF CRAVINGS').toUpperCase()}</h2>
          {branchName && (
            <p className="receipt-cafe-meta">
              {branchName}
            </p>
          )}
          {(restaurant?.address || restaurant?.phone || restaurant?.gstin) && (
            <p className="receipt-cafe-meta" style={{ fontSize: '0.72rem' }}>
              {[restaurant?.address, restaurant?.phone ? `Ph: ${restaurant.phone}` : '', restaurant?.gstin ? `GSTIN: ${restaurant.gstin}` : '']
                .filter(Boolean)
                .join(' • ')}
            </p>
          )}
          <span className="receipt-veg-tag">🌿 {(restaurant?.tagline || '100% PURE VEGETARIAN').toUpperCase()}</span>
        </div>

        {/* Metadata Grid */}
        <div className="receipt-meta-grid">
          <div>
            <span>Token Number</span>
            <strong>#{order.id}</strong>
          </div>
          <div>
            <span>Date & Time</span>
            <strong>{date} {time}</strong>
          </div>
          <div>
            <span>Billing Type</span>
            <strong>
              {order.orderType === 'hd'
                ? 'COC HD • HOTEL ORDER'
                : order.orderSource === 'cafe-pos'
                ? 'CAFE COUNTER BILL'
                : 'TABLE / QR ORDER'}
            </strong>
          </div>
          <div>
            <span>Payment Status</span>
            <strong style={{ color: activePayment === 'cash' ? '#15803D' : activePayment === 'upi' ? '#1D4ED8' : '#B45309' }}>
              {activePayment === 'cash' ? 'CASH (OFFLINE)' : activePayment === 'upi' ? 'UPI (ONLINE)' : 'UNMARKED'}
            </strong>
          </div>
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
            <strong>₹{order.totalAmount}</strong>
          </div>
          <div className="receipt-total-row">
            <span style={{ color: '#78716C' }}>Taxes & Pure Veg Surcharge</span>
            <span style={{ color: '#15803D', fontWeight: '700' }}>Included</span>
          </div>
          <div className="receipt-total-row grand">
            <span>Total Bill Amount</span>
            <span style={{ color: 'var(--color-espresso)' }}>₹{order.totalAmount}</span>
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
          {/* Direct Bluetooth Print for Seznik Veer & Portable Thermal */}
          <button 
            onClick={handleBluetoothPrint}
            disabled={isPrintingBt}
            className="reports-action-btn bluetooth"
            style={{ flex: 1, justifyContent: 'center' }}
            id="bluetooth-print-receipt-btn"
            title="Print directly to Seznik Veer via Bluetooth"
          >
            {isPrintingBt ? <Loader2 size={14} className="spin-slow" /> : <Bluetooth size={14} />}
            <span>{isPrintingBt ? 'Printing...' : 'Bluetooth Print'}</span>
          </button>

          <button 
            onClick={onClose}
            className="reports-action-btn secondary"
            style={{ flex: 0.6, justifyContent: 'center' }}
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
