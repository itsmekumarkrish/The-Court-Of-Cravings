import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer } from 'lucide-react';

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

export default function ReceiptModal({ order, restaurant, onClose }) {
  useEffect(() => {
    document.body.classList.add('receipt-open');
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('receipt-open');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  if (!order) return null;

  const { date, time } = formatDateTime(order.createdAt);
  const restName = restaurant?.name || 'The Court Of Cravings';
  const branchName = restaurant?.branchName || 'Diyanvi Hotel Branch';

  const handlePrint = () => {
    window.print();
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
          <h2 className="receipt-cafe-title">THE COURT OF CRAVINGS</h2>
          <p className="receipt-cafe-meta">
            {branchName}
          </p>
          <span className="receipt-veg-tag">🌿 100% PURE VEGETARIAN</span>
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
          <div style={{ gridColumn: '1 / -1' }}>
            <span>Billing Type</span>
            <strong>TABLE / QR ORDER</strong>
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

        {/* Actions Footer */}
        <div className="receipt-actions-footer no-print">
          <button 
            onClick={handlePrint}
            className="reports-action-btn primary"
            style={{ flex: 1, justifyContent: 'center' }}
            id="print-receipt-btn"
          >
            <Printer size={14} />
            <span>Print Bill</span>
          </button>
          <button 
            onClick={onClose}
            className="reports-action-btn secondary"
            style={{ flex: 1, justifyContent: 'center' }}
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
