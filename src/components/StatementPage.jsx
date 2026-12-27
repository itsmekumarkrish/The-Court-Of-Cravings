import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft, RefreshCw, Download, CheckCircle2,
  ChevronDown, ChevronUp, FileText, Building2
} from 'lucide-react';
import { getOutletById } from '../services/outletService';
import {
  getAllOrders, subscribeToOrders, syncOrdersFromCloud, isHDOrder
} from '../services/orderService';
import {
  getLocalDeliveryOrders,
  subscribeToLocalDelivery,
  syncDeliveryOrdersFromCloud,
  getOrderPaymentChannel,
  getOrderPaymentLabel,
  isDeliveryOrder
} from '../services/deliverySandboxService';
import ReceiptModal from './ReceiptModal';
import PlatformLogo from './PlatformLogo';

function formatTime(dateStr) {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return 'N/A';
  }
}

function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey) {
  if (!monthKey || monthKey === 'all') return 'ALL MONTHS';
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1)
    .toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
    .toUpperCase();
}

export default function StatementPage({
  currentRestaurantId = 'court-diyanvi',
  onBackToReports
}) {
  const [orders, setOrders] = useState(() => getAllOrders(currentRestaurantId));
  const [deliveryOrders, setDeliveryOrders] = useState(() => getLocalDeliveryOrders(currentRestaurantId));
  const [reportMode, setReportMode] = useState('regular'); // 'regular' | 'hd'
  const [statementMonth, setStatementMonth] = useState(() => getCurrentMonthKey());
  const [expandedDayKey, setExpandedDayKey] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState(null);

  const restaurant = useMemo(() => {
    return getOutletById(currentRestaurantId);
  }, [currentRestaurantId]);

  useEffect(() => {
    const unsubscribePos = subscribeToOrders((newOrders) => {
      setOrders(newOrders);
    }, currentRestaurantId);
    const unsubscribeDelivery = subscribeToLocalDelivery(currentRestaurantId, ({ orders: nextDelivery }) => {
      if (Array.isArray(nextDelivery)) {
        setDeliveryOrders(nextDelivery);
      }
    });
    return () => {
      unsubscribePos();
      unsubscribeDelivery();
    };
  }, [currentRestaurantId]);

  const validDeliveryOrders = useMemo(() => {
    return deliveryOrders.filter(o => !o.isSampleDemo && o.status !== 'cancelled');
  }, [deliveryOrders]);

  const showDeliveryChannels = useMemo(() => {
    return reportMode === 'regular' && (restaurant.id !== 'court-diyanvi' || validDeliveryOrders.length > 0);
  }, [reportMode, restaurant.id, validDeliveryOrders.length]);

  const combinedOrders = useMemo(() => {
    if (reportMode === 'hd' || validDeliveryOrders.length === 0) return orders;
    return [...orders, ...validDeliveryOrders];
  }, [orders, validDeliveryOrders, reportMode]);

  const modeOrders = useMemo(() => {
    return combinedOrders
      .filter(o => o.restaurantId === restaurant.id)
      .filter(o => (reportMode === 'hd' ? isHDOrder(o) : !isHDOrder(o)));
  }, [combinedOrders, restaurant.id, reportMode]);

  const hdOrdersCount = useMemo(() => {
    return orders.filter(o => o.restaurantId === restaurant.id && isHDOrder(o)).length;
  }, [orders, restaurant.id]);

  const availableMonths = useMemo(() => {
    const keys = new Set([getCurrentMonthKey()]);
    modeOrders.forEach(o => {
      if (!o.createdAt) return;
      const d = new Date(o.createdAt);
      keys.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    });
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [modeOrders]);

  const monthOrders = useMemo(() => {
    return modeOrders
      .filter(o => {
        if (!statementMonth || statementMonth === 'all' || !o.createdAt) return true;
        const d = new Date(o.createdAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return key === statementMonth;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [modeOrders, statementMonth]);

  const dailyStatementRows = useMemo(() => {
    const dayMap = {};
    monthOrders.forEach(o => {
      if (!o.createdAt) return;
      const d = new Date(o.createdAt);
      const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (!dayMap[dayKey]) {
        dayMap[dayKey] = {
          dayKey,
          dayNum: String(d.getDate()).padStart(2, '0'),
          monthShort: d.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase(),
          fullDate: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          latestCreatedAt: o.createdAt,
          totalAmount: 0,
          cashRevenue: 0,
          upiRevenue: 0,
          swiggyRevenue: 0,
          zomatoRevenue: 0,
          unmarkedRevenue: 0,
          orders: []
        };
      }
      const entry = dayMap[dayKey];
      const amt = Number(o.totalAmount) || 0;
      const channel = getOrderPaymentChannel(o);
      entry.totalAmount += amt;
      if (channel === 'cash') entry.cashRevenue += amt;
      else if (channel === 'upi') entry.upiRevenue += amt;
      else if (channel === 'swiggy') entry.swiggyRevenue += amt;
      else if (channel === 'zomato') entry.zomatoRevenue += amt;
      else entry.unmarkedRevenue += amt;
      if (new Date(o.createdAt) > new Date(entry.latestCreatedAt)) {
        entry.latestCreatedAt = o.createdAt;
      }
      entry.orders.push(o);
    });

    return Object.values(dayMap).sort((a, b) => b.dayKey.localeCompare(a.dayKey));
  }, [monthOrders]);

  const summary = useMemo(() => {
    return dailyStatementRows.reduce(
      (acc, day) => {
        acc.totalRevenue += day.totalAmount;
        acc.cashRevenue += day.cashRevenue;
        acc.upiRevenue += day.upiRevenue;
        acc.swiggyRevenue += day.swiggyRevenue;
        acc.zomatoRevenue += day.zomatoRevenue;
        acc.totalOrders += day.orders.length;
        return acc;
      },
      { totalRevenue: 0, cashRevenue: 0, upiRevenue: 0, swiggyRevenue: 0, zomatoRevenue: 0, totalOrders: 0 }
    );
  }, [dailyStatementRows]);

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    const [freshPos, freshDelivery] = await Promise.all([
      syncOrdersFromCloud(currentRestaurantId),
      syncDeliveryOrdersFromCloud(currentRestaurantId)
    ]);
    setOrders(freshPos);
    setDeliveryOrders(freshDelivery);
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const handleDownloadStatementCSV = () => {
    setIsExporting(true);
    try {
      const headers = showDeliveryChannels
        ? ['Date', 'Orders Count', 'Cash Sales (INR)', 'Online UPI Sales (INR)', 'Swiggy Sales (INR)', 'Zomato Sales (INR)', 'Unmarked Sales (INR)', 'Total Day Revenue (INR)', 'Last Order Time']
        : ['Date', 'Orders Count', 'Cash Sales (INR)', 'Online UPI Sales (INR)', 'Unmarked Sales (INR)', 'Total Day Revenue (INR)', 'Last Order Time'];
      const rows = dailyStatementRows.map(day => [
        `"${day.fullDate}"`,
        day.orders.length,
        day.cashRevenue,
        day.upiRevenue,
        ...(showDeliveryChannels ? [day.swiggyRevenue, day.zomatoRevenue] : []),
        day.unmarkedRevenue,
        day.totalAmount,
        `"${formatTime(day.latestCreatedAt)}"`
      ]);

      const summaryLines = [
        `"${restaurant.name.toUpperCase()} - DAILY ${reportMode === 'hd' ? 'COC HD ' : ''}STATEMENT"`,
        `"Period:","${formatMonthLabel(statementMonth)}"`,
        `"Generated On:","${new Date().toLocaleString('en-IN')}"`,
        `"Total Days:",${dailyStatementRows.length}`,
        `"Total Orders:",${summary.totalOrders}`,
        `"Total Revenue (INR):",${summary.totalRevenue}`,
        `"Cash Sales (INR):",${summary.cashRevenue}`,
        `"Online UPI Sales (INR):",${summary.upiRevenue}`,
        ...(showDeliveryChannels ? [
          `"Swiggy Sales (INR):",${summary.swiggyRevenue}`,
          `"Zomato Sales (INR):",${summary.zomatoRevenue}`
        ] : []),
        `""`,
        headers.join(',')
      ];

      const csvContent = summaryLines.join('\n') + '\n' + rows.map(r => r.join(',')).join('\n');
      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const outletSlug = (restaurant.name || 'Outlet').trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Outlet';
      link.href = url;
      link.download = `${outletSlug}_${reportMode === 'hd' ? 'COC_HD_' : ''}Statement_${statementMonth}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download statement CSV', err);
    } finally {
      setTimeout(() => setIsExporting(false), 500);
    }
  };

  return (
    <div className="reports-page-wrapper">
      {/* Top Toolbar Card */}
      <div className="reports-toolbar-card statement-toolbar-card no-print">
        <div className="reports-toolbar-left">
          <button
            type="button"
            onClick={onBackToReports}
            className="reports-nav-back-pill"
            id="statement-back-reports-btn"
          >
            <ArrowLeft size={14} />
            <span>Reports</span>
          </button>
          <div>
            <h2 className="reports-headline">
              {reportMode === 'hd' ? 'COC HD Daily Statement' : 'Daily Sales Statement'}
            </h2>
            <p className="reports-subhead">
              {restaurant.name} • Day-by-Day Settlement Summary
            </p>
          </div>
        </div>

        <div className="reports-toolbar-actions">
          {restaurant.hasCocHd && (
            <>
              <button
                type="button"
                onClick={() => {
                  setReportMode('regular');
                  setExpandedDayKey(null);
                }}
                className={`reports-action-btn ${reportMode === 'regular' ? 'hd-active' : 'hd-toggle'}`}
                id="statement-cafe-btn"
              >
                <span>Cafe</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReportMode('hd');
                  setExpandedDayKey(null);
                }}
                className={`reports-action-btn ${reportMode === 'hd' ? 'hd-active' : 'hd-toggle'}`}
                id="statement-coc-hd-btn"
              >
                <Building2 size={13} />
                <span>{`COC HD (${hdOrdersCount})`}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            className="reports-action-btn secondary"
            id="statement-refresh-btn"
          >
            <RefreshCw size={13} className={isRefreshing ? 'spin-icon' : ''} />
            <span>{isRefreshing ? 'Syncing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Compact Statement Month Summary Strip */}
      <div className={`statement-summary-strip ${showDeliveryChannels ? 'with-aggregators' : ''}`}>
        <div className="statement-summary-cell">
          <span>TOTAL ({dailyStatementRows.length} {dailyStatementRows.length === 1 ? 'DAY' : 'DAYS'})</span>
          <strong>₹{summary.totalRevenue.toLocaleString('en-IN')}</strong>
        </div>
        <div className="statement-summary-cell">
          <span>CASH</span>
          <strong style={{ color: '#15803D' }}>₹{summary.cashRevenue.toLocaleString('en-IN')}</strong>
        </div>
        <div className="statement-summary-cell">
          <span>ONLINE (UPI)</span>
          <strong style={{ color: '#1D4ED8' }}>₹{summary.upiRevenue.toLocaleString('en-IN')}</strong>
        </div>
        {showDeliveryChannels && (
          <>
            <div className="statement-summary-cell">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <PlatformLogo platform="swiggy" size={13} />
                <span>SWIGGY</span>
              </span>
              <strong style={{ color: '#EA580C' }}>₹{summary.swiggyRevenue.toLocaleString('en-IN')}</strong>
            </div>
            <div className="statement-summary-cell">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <PlatformLogo platform="zomato" size={13} />
                <span>ZOMATO</span>
              </span>
              <strong style={{ color: '#DC2626' }}>₹{summary.zomatoRevenue.toLocaleString('en-IN')}</strong>
            </div>
          </>
        )}
        <div className="statement-summary-cell">
          <span>ORDERS</span>
          <strong>{summary.totalOrders}</strong>
        </div>
      </div>

      {/* Dedicated Day-by-Day Statement Card */}
      <div className="statement-card" id="dedicated-statement-card">
        <div className="statement-header-bar">
          <div className="statement-month-select-wrap" title="Select Statement Month">
            <span>{formatMonthLabel(statementMonth)}</span>
            <ChevronDown size={15} />
            <select
              value={statementMonth}
              onChange={(e) => {
                setStatementMonth(e.target.value);
                setExpandedDayKey(null);
              }}
              className="statement-month-select"
              id="statement-month-select"
              aria-label="Statement Month"
            >
              {availableMonths.map(mKey => (
                <option key={mKey} value={mKey}>
                  {formatMonthLabel(mKey)}
                </option>
              ))}
              <option value="all">ALL MONTHS</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleDownloadStatementCSV}
            disabled={isExporting || dailyStatementRows.length === 0}
            className="statement-download-btn"
            id="statement-download-btn"
          >
            <Download size={14} />
            <span>{isExporting ? 'Preparing...' : 'Download Statement'}</span>
          </button>
        </div>

        {dailyStatementRows.length === 0 ? (
          <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#78716C', fontSize: '0.84rem' }}>
            <FileText size={28} color="#C5A880" style={{ marginBottom: '0.5rem' }} />
            <p style={{ margin: 0, fontWeight: '700', color: 'var(--color-espresso)' }}>
              No orders recorded for {formatMonthLabel(statementMonth)}
            </p>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem' }}>
              Choose another month from the dropdown above to view past statements.
            </p>
          </div>
        ) : (
          <div className="statement-days-list">
            {dailyStatementRows.map(day => {
              const isExpanded = expandedDayKey === day.dayKey;
              return (
                <div key={day.dayKey} className="statement-day-wrapper">
                  <button
                    type="button"
                    className="statement-day-row"
                    onClick={() => setExpandedDayKey(isExpanded ? null : day.dayKey)}
                    id={`statement-day-${day.dayKey}`}
                  >
                    <div className="statement-day-left">
                      <div className="statement-cal-badge">
                        <span className="statement-cal-month">{day.monthShort}</span>
                        <span className="statement-cal-day">{day.dayNum}</span>
                      </div>

                      <div className="statement-day-info">
                        <strong>{day.fullDate}</strong>
                        <span className="statement-day-sub">
                          {day.orders.length} {day.orders.length === 1 ? 'Order' : 'Orders'} • Cash ₹{day.cashRevenue.toLocaleString('en-IN')} • Online ₹{day.upiRevenue.toLocaleString('en-IN')}
                          {showDeliveryChannels && (day.swiggyRevenue > 0 || day.zomatoRevenue > 0)
                            ? ` • Swiggy ₹${day.swiggyRevenue.toLocaleString('en-IN')} • Zomato ₹${day.zomatoRevenue.toLocaleString('en-IN')}`
                            : ''}
                        </span>
                        <span className="statement-day-meta">
                          Last order at {formatTime(day.latestCreatedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="statement-day-right">
                      <strong className="statement-day-total">
                        ₹{day.totalAmount.toLocaleString('en-IN')}
                      </strong>
                      <span className="statement-status-pill">
                        <span>Recorded</span>
                        <CheckCircle2 size={13} color="#15803D" />
                        {isExpanded ? <ChevronUp size={13} color="#78716C" /> : <ChevronDown size={13} color="#78716C" />}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="statement-day-details">
                      {day.orders.map((order, idx) => (
                        <div key={order._fbKey || `${isDeliveryOrder(order) ? 'dlv' : 'pos'}-${order.id}-${order.createdAt || ''}-${idx}`} className="statement-order-line">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', minWidth: 0 }}>
                            <strong className="table-token-badge">{order.id}</strong>
                            <span style={{ fontSize: '0.72rem', color: '#57534E', fontWeight: '600' }}>
                              {formatTime(order.createdAt)}
                            </span>
                            <span className={`ledger-pay-badge ${getOrderPaymentChannel(order)}`}>
                              {getOrderPaymentLabel(order)}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexShrink: 0 }}>
                            <strong style={{ fontSize: '0.84rem', color: 'var(--color-espresso)' }}>
                              ₹{order.totalAmount}
                            </strong>
                            <button
                              type="button"
                              onClick={() => setReceiptOrder(order)}
                              className="table-view-receipt-btn"
                            >
                              Bill
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {receiptOrder && (
        <ReceiptModal
          order={combinedOrders.find(o => (
            receiptOrder._fbKey && o._fbKey
              ? o._fbKey === receiptOrder._fbKey
              : o.id === receiptOrder.id && o.createdAt === receiptOrder.createdAt && isDeliveryOrder(o) === isDeliveryOrder(receiptOrder)
          )) || receiptOrder}
          restaurant={restaurant}
          onClose={() => setReceiptOrder(null)}
          onOrderUpdated={() => {
            setOrders(getAllOrders(currentRestaurantId));
            setDeliveryOrders(getLocalDeliveryOrders(currentRestaurantId));
          }}
        />
      )}
    </div>
  );
}
