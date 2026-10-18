import React, { useState, useEffect, useMemo, useRef } from 'react';
import { RESTAURANTS } from '../data/menuData';
import { 
  getAllOrders, updateOrderStatus, subscribeToOrders, 
  playNewOrderAlert, unlockAudio, playChime,
  removeOrderFromKitchen, clearCompletedKitchenOrders,
  VOICE_OPTIONS, getVoicePreference, setVoicePreference, speakNewOrder
} from '../services/orderService';
import { ChefHat, Volume2, VolumeX, ArrowLeft, RefreshCw, Sparkles, Clock, BarChart3, Trash2, CheckCheck, Receipt, Bell, Mic } from 'lucide-react';
import ReceiptModal from './ReceiptModal';

function formatTimeAgo(dateStr) {
  if (!dateStr) return 'Just now';
  try {
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diff < 60) return 'Just now';
    const minutes = Math.floor(diff / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  } catch {
    return 'Just now';
  }
}

export default function RestaurantDashboard({ 
  currentRestaurantId = 'court-diyanvi',
  onBackToMenu,
  onOpenReports
}) {
  const [orders, setOrders] = useState(() => getAllOrders());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [selectedVoice, setSelectedVoice] = useState(() => getVoicePreference());
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState('Just now');
  const [receiptOrder, setReceiptOrder] = useState(null);

  const knownOrderIdsRef = useRef(new Set(orders.map(o => o.id)));
  const isFirstLoadRef = useRef(true);

  const restaurant = useMemo(() => {
    return RESTAURANTS.find(r => r.id === currentRestaurantId) || RESTAURANTS[0];
  }, [currentRestaurantId]);

  // Strict sorting: Newest orders ALWAYS appear at the very top, hiding dismissed cards
  const cafeOrders = useMemo(() => {
    return orders
      .filter(o => o.restaurantId === restaurant.id && !o.dismissedFromKitchen)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, restaurant.id]);

  const completedCount = useMemo(() => {
    return cafeOrders.filter(o => o.status === 'completed').length;
  }, [cafeOrders]);

  const handleRemoveCard = (orderId, e) => {
    if (e) e.stopPropagation();
    removeOrderFromKitchen(orderId);
    const fresh = getAllOrders();
    setOrders(fresh);
  };

  const handleClearAllCompleted = () => {
    clearCompletedKitchenOrders(restaurant.id);
    const fresh = getAllOrders();
    setOrders(fresh);
  };

  // Auto-sync mechanism: BroadcastChannel + storage events + 2.5s polling heartbeat
  useEffect(() => {
    const handleNewData = (freshOrders) => {
      // First load / refresh: populate known orders without alert
      if (isFirstLoadRef.current) {
        isFirstLoadRef.current = false;
        knownOrderIdsRef.current = new Set(freshOrders.map(o => o.id));
        setOrders(freshOrders);
        return;
      }

      // Check if new incoming orders arrived
      const newIncomingOrders = freshOrders.filter(o => !knownOrderIdsRef.current.has(o.id));
      if (newIncomingOrders.length > 0) {
        newIncomingOrders.forEach(o => knownOrderIdsRef.current.add(o.id));
        
        if (soundEnabled) {
          const newest = [...newIncomingOrders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
          if (newest) {
            playNewOrderAlert(newest.id, selectedVoice);
          }
        }
      }

      setOrders(freshOrders);
      setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };

    // 1. Cross-tab & Real-time Cloud event listener
    const unsubscribe = subscribeToOrders((newOrders) => {
      handleNewData(newOrders);
    });

    // 2. High-frequency 2-second background sync heartbeat
    const interval = setInterval(() => {
      const fresh = getAllOrders();
      if (JSON.stringify(fresh) !== JSON.stringify(orders)) {
        handleNewData(fresh);
      }
    }, 2000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [orders, soundEnabled, selectedVoice]);

  // Handle changing announcement voice
  const handleVoiceChange = (e) => {
    const newVoice = e.target.value;
    setSelectedVoice(newVoice);
    setVoicePreference(newVoice);
    unlockAudio();
    if (soundEnabled) {
      if (newVoice === 'chime-only') {
        playChime();
      } else {
        const voiceObj = VOICE_OPTIONS.find(v => v.id === newVoice);
        const voiceLabel = voiceObj ? voiceObj.label.replace(/^[^\w]+/, '') : 'Voice updated';
        speakNewOrder(`Voice set to ${voiceLabel}. New order received.`, newVoice);
      }
    }
  };

  // Manual Sync button handler
  const handleManualSync = () => {
    setIsSyncing(true);
    const fresh = getAllOrders();
    setOrders(fresh);
    setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    
    setTimeout(() => {
      setIsSyncing(false);
    }, 600);
  };

  const handleNextStatus = (orderId, currentStatus) => {
    let nextStatus = 'preparing';
    if (currentStatus === 'new') nextStatus = 'preparing';
    else if (currentStatus === 'preparing') nextStatus = 'ready';
    else if (currentStatus === 'ready') nextStatus = 'completed';

    updateOrderStatus(orderId, nextStatus);
    const updated = getAllOrders();
    setOrders(updated);
  };


  return (
    <div className="dashboard-mobile-wrap">
      {/* Top Bar */}
      <div className="dash-top-bar">
        <div style={{ minWidth: 0 }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Live Kitchen Order Feed
          </h3>
          <p style={{ fontSize: '0.7rem', color: 'var(--color-gold)', fontWeight: '700' }}>
            {restaurant.branchName} • Real-Time Order Stream
          </p>
        </div>

        <div className="dash-top-actions">
          {/* 1. Sync Refresh Button */}
          <button 
            onClick={handleManualSync}
            className={`dash-sync-btn ${isSyncing ? 'spinning' : ''}`}
            title={`Click to sync orders manually (Last synced: ${lastSyncTime})`}
            id="manual-sync-btn"
          >
            <RefreshCw size={13} className={isSyncing ? 'spin-icon' : ''} />
            <span>{isSyncing ? 'Syncing…' : 'Sync'}</span>
          </button>

          {/* 2. View & Download Reports Button */}
          {onOpenReports && (
            <button
              onClick={onOpenReports}
              className="dash-sync-btn"
              title="View & Download Sales Reports"
              id="dash-reports-btn"
            >
              <BarChart3 size={13} />
              <span>Reports</span>
            </button>
          )}

          {/* 3. Speaker Voice & Chime Toggle */}
          <button 
            onClick={() => {
              unlockAudio();
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) {
                playNewOrderAlert('101', selectedVoice);
              }
            }}
            className={`sound-speaker-btn ${soundEnabled ? 'active' : ''}`}
            title={soundEnabled ? 'Speaker Voice & Chime ON (Click to mute)' : 'Speaker Muted (Click to turn ON)'}
            id="speaker-toggle-btn"
          >
            {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
            <span>{soundEnabled ? 'Sound ON' : 'Muted'}</span>
          </button>

          {/* 3b. Announcement Voice Selector Dropdown */}
          <div className="voice-selector-box" title="Change Announcement Voice & Accent">
            <Mic size={12} style={{ color: 'var(--color-gold)', flexShrink: 0 }} />
            <select
              value={selectedVoice}
              onChange={handleVoiceChange}
              className="dash-voice-select"
              id="dash-voice-select"
              aria-label="Order Announcement Voice"
            >
              {VOICE_OPTIONS.map(opt => (
                <option key={opt.id} value={opt.id} style={{ background: '#1C1917', color: '#FFFFFF' }}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 3c. Immediate Audio Test Button */}
          {soundEnabled && (
            <button
              onClick={() => {
                unlockAudio();
                playNewOrderAlert('101', selectedVoice);
              }}
              className="dash-sync-btn"
              style={{ background: 'rgba(212, 184, 134, 0.18)', border: '1px solid var(--color-gold)', color: 'var(--color-gold)' }}
              title="Click to test kitchen audio chime & voice"
              id="test-sound-btn"
            >
              <Bell size={13} />
              <span>Test Bell</span>
            </button>
          )}

          {/* 4. Back to Menu */}
          <button 
            onClick={onBackToMenu}
            style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.2rem', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', padding: '0.28rem 0.6rem', borderRadius: '9999px', whiteSpace: 'nowrap' }}
          >
            <ArrowLeft size={13} /> Menu
          </button>
        </div>
      </div>

      {/* Auto-Sync Live Indicator Banner */}
      <div className="sync-status-indicator-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span className="live-pulse-dot" />
          <span style={{ fontSize: '0.72rem', fontWeight: '700', color: '#4ADE80' }}>
            Live Auto-Sync Active
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.5)' }}>
            {cafeOrders.length} {cafeOrders.length === 1 ? 'ticket' : 'tickets'}
          </span>
          {completedCount > 0 && (
            <button 
              onClick={handleClearAllCompleted}
              className="btn-clear-completed-all"
              title="Clear all completed tickets from kitchen feed"
              id="clear-all-completed-btn"
            >
              <CheckCheck size={12} />
              <span>Clear Done ({completedCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Orders Feed */}
      {cafeOrders.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '6rem 1rem', color: 'rgba(255,255,255,0.45)' }}>
          <ChefHat size={48} color="#C5A880" style={{ margin: '0 auto 0.75rem', opacity: 0.7 }} />
          <p style={{ fontSize: '1.1rem', fontWeight: '600', color: 'rgba(255,255,255,0.6)', marginBottom: '0.35rem' }}>Kitchen is quiet</p>
          <p style={{ fontSize: '0.82rem' }}>No orders yet for Diyanvi Hotel Branch.</p>
          <button
            onClick={handleManualSync}
            className="dash-sync-btn"
            style={{ margin: '1.25rem auto 0', display: 'flex' }}
          >
            <RefreshCw size={13} /> Check for New Orders
          </button>
        </div>
      ) : (
        <div className="orders-grid">
          {cafeOrders.map((order, index) => {
            const isTopOrder = index === 0 && order.status === 'new';

            return (
              <div 
                key={order.id} 
                className={`order-ticket ${order.status} ${isTopOrder ? 'latest-arrival' : ''}`}
                id={`order-ticket-${order.id}`}
              >
                <div className="ticket-top-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <span className="ticket-token">Token #{order.id}</span>
                    {isTopOrder && (
                      <span className="badge-new-arrival">
                        <Sparkles size={11} /> NEWEST
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.7rem', color: '#78716C', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                      <Clock size={11} /> {formatTimeAgo(order.createdAt)}
                    </span>
                    <span className={`ticket-status-tag ${order.status}`}>
                      {order.status === 'new' && 'NEW'}
                      {order.status === 'preparing' && 'COOKING'}
                      {order.status === 'ready' && 'READY'}
                      {order.status === 'completed' && 'COMPLETED'}
                    </span>
                  </div>
                </div>

                {/* Items Breakdown */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', margin: '0.25rem 0' }}>
                  {order.items.map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                      <span><strong>{item.quantity}x</strong> {item.name}</span>
                      <span>{restaurant.currency}{item.price * item.quantity}</span>
                    </div>
                  ))}
                </div>

                {/* Action Button, Bill Button & Total */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #E7E2DC', paddingTop: '0.5rem', marginTop: '0.25rem', gap: '0.5rem' }}>
                  <strong style={{ fontSize: '0.95rem' }}>{restaurant.currency}{order.totalAmount}</strong>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <button 
                      className="ticket-bill-btn"
                      onClick={() => setReceiptOrder(order)}
                      title="View & Print Bill Receipt"
                      id={`ticket-bill-btn-${order.id}`}
                    >
                      Bill
                    </button>

                    {order.status === 'new' && (
                      <button 
                        className="ticket-action-btn"
                        onClick={() => handleNextStatus(order.id, order.status)}
                      >
                        Accept & Cook
                      </button>
                    )}
                    {order.status === 'preparing' && (
                      <button 
                        className="ticket-action-btn"
                        style={{ background: '#15803D', color: '#FFFFFF' }}
                        onClick={() => handleNextStatus(order.id, order.status)}
                      >
                        Mark Ready
                      </button>
                    )}
                    {order.status === 'ready' && (
                      <button 
                        className="ticket-action-btn"
                        style={{ background: '#231E1B', color: '#FFFFFF' }}
                        onClick={() => handleNextStatus(order.id, order.status)}
                      >
                        Mark Delivered
                      </button>
                    )}
                    {order.status === 'completed' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                        <span style={{ fontSize: '0.75rem', color: '#15803D', fontWeight: '800' }}>
                          ✓ Done
                        </span>
                        <button 
                          className="ticket-remove-card-btn"
                          onClick={(e) => handleRemoveCard(order.id, e)}
                          title="Remove card from kitchen screen"
                          id={`remove-card-${order.id}`}
                        >
                          <Trash2 size={12} />
                          <span>Remove Card</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Guest Receipt Modal for printing bills */}
      <ReceiptModal 
        order={receiptOrder}
        restaurant={restaurant}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}
