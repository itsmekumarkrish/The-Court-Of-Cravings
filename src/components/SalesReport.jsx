import React, { useState, useMemo, useEffect } from 'react';
import { 
  Download, Printer, ArrowLeft, RefreshCw, 
  Calendar, FileSpreadsheet, Search, CheckCircle2, Clock, Trash2,
  X, Receipt, TrendingUp, CalendarDays
} from 'lucide-react';
import { RESTAURANTS } from '../data/menuData';
import { getAllOrders, subscribeToOrders, deleteOrder } from '../services/orderService';
import ReceiptModal from './ReceiptModal';

// Format helper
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

// Pure filter function defined outside component to satisfy React purity rules
function filterOrders(orders, restaurantId, dateRange, customFrom, customTo) {
  const now = new Date();
  const todayStr = now.toDateString();
  
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayStr = yesterday.toDateString();

  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  return orders
    .filter(o => o.restaurantId === restaurantId)
    .filter(o => {
      if (!o.createdAt) return true;
      const oDate = new Date(o.createdAt);
      if (dateRange === 'today') {
        return oDate.toDateString() === todayStr;
      }
      if (dateRange === 'yesterday') {
        return oDate.toDateString() === yesterdayStr;
      }
      if (dateRange === 'week') {
        return oDate >= sevenDaysAgo;
      }
      if (dateRange === 'month') {
        return oDate >= firstDayOfMonth;
      }
      if (dateRange === 'custom') {
        if (customFrom) {
          const [fy, fm, fd] = customFrom.split('-').map(Number);
          const fromDate = new Date(fy, fm - 1, fd, 0, 0, 0, 0);
          if (oDate < fromDate) return false;
        }
        if (customTo) {
          const [ty, tm, td] = customTo.split('-').map(Number);
          const toDate = new Date(ty, tm - 1, td, 23, 59, 59, 999);
          if (oDate > toDate) return false;
        }
        return true;
      }
      return true; // 'all'
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export default function SalesReport({ 
  currentRestaurantId = 'court-diyanvi',
  onBackToKitchen,
  onBackToMenu 
}) {
  const [orders, setOrders] = useState(() => getAllOrders());
  const [dateRange, setDateRange] = useState('all'); // 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [generatedDate] = useState(() => new Date().toLocaleString('en-IN'));
  const [hoveredBar, setHoveredBar] = useState(null);
  const [receiptOrder, setReceiptOrder] = useState(null);

  const restaurant = useMemo(() => {
    return RESTAURANTS.find(r => r.id === currentRestaurantId) || RESTAURANTS[0];
  }, [currentRestaurantId]);

  // Subscribe to live order updates so reports stay 100% in sync
  useEffect(() => {
    const unsubscribe = subscribeToOrders((newOrders) => {
      setOrders(newOrders);
    });
    return () => unsubscribe();
  }, []);

  // Refresh orders from local storage
  const refreshData = () => {
    setOrders(getAllOrders());
  };

  // Filter orders by restaurant and selected date range
  const filteredOrders = useMemo(() => {
    return filterOrders(orders, restaurant.id, dateRange, customFrom, customTo);
  }, [orders, restaurant.id, dateRange, customFrom, customTo]);

  // Search filtered orders
  const displayOrders = useMemo(() => {
    if (!searchQuery.trim()) return filteredOrders;
    const q = searchQuery.toLowerCase();
    return filteredOrders.filter(o => {
      const matchToken = String(o.id).toLowerCase().includes(q);
      const matchItem = (o.items || []).some(item => item.name.toLowerCase().includes(q));
      const matchStatus = (o.status || '').toLowerCase().includes(q);
      return matchToken || matchItem || matchStatus;
    });
  }, [filteredOrders, searchQuery]);

  // Summary Metrics
  const metrics = useMemo(() => {
    const totalOrders = filteredOrders.length;
    const totalRevenue = filteredOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    
    const completedCount = filteredOrders.filter(o => o.status === 'completed').length;
    const preparingCount = filteredOrders.filter(o => o.status === 'preparing').length;
    const newCount = filteredOrders.filter(o => o.status === 'new').length;
    const readyCount = filteredOrders.filter(o => o.status === 'ready').length;

    // Item-level popularity
    const itemMap = {};
    filteredOrders.forEach(o => {
      (o.items || []).forEach(it => {
        if (!itemMap[it.name]) {
          itemMap[it.name] = { name: it.name, quantity: 0, revenue: 0, price: it.price || 0 };
        }
        const qty = it.quantity || 1;
        itemMap[it.name].quantity += qty;
        itemMap[it.name].revenue += (it.price || 0) * qty;
      });
    });

    const topItems = Object.values(itemMap).sort((a, b) => b.quantity - a.quantity);
    const maxQty = topItems.length > 0 ? topItems[0].quantity : 1;

    return {
      totalOrders,
      totalRevenue,
      avgOrderValue,
      completedCount,
      preparingCount,
      newCount,
      readyCount,
      activeCount: newCount + preparingCount + readyCount,
      topItems,
      maxQty
    };
  }, [filteredOrders]);

  // Compute Daily / Hourly chart distribution data
  const chartData = useMemo(() => {
    if (filteredOrders.length === 0) return [];

    const uniqueDates = new Set(
      filteredOrders.map(o => o.createdAt ? new Date(o.createdAt).toDateString() : '')
    );
    const isSingleDay = uniqueDates.size <= 1;

    if (isSingleDay) {
      // Group by 2-hour interval slots
      const slots = [
        { label: '8-10 AM', start: 8, end: 10, revenue: 0, count: 0 },
        { label: '10-12 PM', start: 10, end: 12, revenue: 0, count: 0 },
        { label: '12-2 PM', start: 12, end: 14, revenue: 0, count: 0 },
        { label: '2-4 PM', start: 14, end: 16, revenue: 0, count: 0 },
        { label: '4-6 PM', start: 16, end: 18, revenue: 0, count: 0 },
        { label: '6-8 PM', start: 18, end: 20, revenue: 0, count: 0 },
        { label: '8-10 PM', start: 20, end: 22, revenue: 0, count: 0 },
        { label: '10 PM+', start: 22, end: 24, revenue: 0, count: 0 }
      ];

      filteredOrders.forEach(o => {
        const hour = o.createdAt ? new Date(o.createdAt).getHours() : 12;
        const rev = Number(o.totalAmount) || 0;
        const slot = slots.find(s => hour >= s.start && hour < s.end) || slots[slots.length - 1];
        slot.revenue += rev;
        slot.count += 1;
      });

      return slots.map(s => ({
        key: s.label,
        label: s.label,
        revenue: s.revenue,
        count: s.count
      }));
    } else {
      // Group by Day (YYYY-MM-DD)
      const dayMap = {};
      const sortedAsc = [...filteredOrders].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      sortedAsc.forEach(o => {
        if (!o.createdAt) return;
        const d = new Date(o.createdAt);
        const key = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        if (!dayMap[key]) {
          dayMap[key] = { key, label, revenue: 0, count: 0 };
        }
        dayMap[key].revenue += Number(o.totalAmount) || 0;
        dayMap[key].count += 1;
      });
      return Object.values(dayMap);
    }
  }, [filteredOrders]);

  const chartMetrics = useMemo(() => {
    if (chartData.length === 0) return { maxRev: 1, peakItem: null, avgRev: 0 };
    const maxRev = Math.max(...chartData.map(d => d.revenue), 100);
    const peakItem = [...chartData].sort((a, b) => b.revenue - a.revenue)[0];
    const totalRev = chartData.reduce((sum, d) => sum + d.revenue, 0);
    const nonZeroBars = chartData.filter(d => d.revenue > 0).length || 1;
    const avgRev = Math.round(totalRev / nonZeroBars);
    return { maxRev, peakItem, avgRev };
  }, [chartData]);

  // Delete an order permanently (e.g. mistake or test order)
  const handleDeleteOrder = (orderId) => {
    if (window.confirm(`Are you sure you want to permanently delete Order #${orderId}?`)) {
      deleteOrder(orderId);
      setOrders(getAllOrders());
    }
  };

  // Download CSV Report
  const handleDownloadCSV = () => {
    setIsExporting(true);
    try {
      const headers = ['Token #', 'Date', 'Time', 'Status', 'Items Ordered', 'Items Count', 'Total Amount (INR)', 'Notes'];
      
      const rows = filteredOrders.map(o => {
        const { date, time } = formatDateTime(o.createdAt);
        const itemsStr = (o.items || []).map(i => `${i.quantity}x ${i.name}`).join('; ');
        const totalItemsCount = (o.items || []).reduce((acc, i) => acc + (i.quantity || 1), 0);
        return [
          `#${o.id}`,
          `"${date}"`,
          `"${time}"`,
          `"${o.status.toUpperCase()}"`,
          `"${itemsStr.replace(/"/g, '""')}"`,
          totalItemsCount,
          o.totalAmount,
          `"${(o.notes || '').replace(/"/g, '""')}"`
        ];
      });

      const periodLabel = dateRange === 'custom' 
        ? `CUSTOM (${customFrom || 'ANY'} TO ${customTo || 'ANY'})`
        : dateRange.toUpperCase();

      const summaryLines = [
        `"THE COURT OF CRAVINGS - SALES & ORDERS REPORT"`,
        `"Branch:","${restaurant.name} - ${restaurant.branchName}"`,
        `"Report Period:","${periodLabel}"`,
        `"Generated On:","${new Date().toLocaleString('en-IN')}"`,
        `"Total Orders:",${metrics.totalOrders}`,
        `"Total Revenue (INR):",${metrics.totalRevenue}`,
        `"Average Order Value (INR):",${metrics.avgOrderValue}`,
        `"Completed Orders:",${metrics.completedCount}`,
        `""`,
        headers.join(',')
      ];

      const csvContent = summaryLines.join('\n') + '\n' + rows.map(r => r.join(',')).join('\n');
      
      // UTF-8 BOM ensures proper display in Microsoft Excel and Google Sheets
      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const timestamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `Court_Of_Cravings_Report_${dateRange}_${timestamp}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export CSV', err);
    } finally {
      setTimeout(() => setIsExporting(false), 600);
    }
  };

  // Print or Save as PDF Report
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="reports-page-wrapper">
      {/* Clean Single Toolbar (Eliminating redundant dark box header) */}
      <div className="reports-toolbar-card no-print">
        <div className="reports-toolbar-left">
          <button 
            onClick={onBackToKitchen}
            className="reports-nav-back-pill"
            title="Return to Kitchen Orders Feed"
            id="back-to-kitchen-btn"
          >
            <ArrowLeft size={14} />
            <span>Kitchen</span>
          </button>
          <div>
            <h2 className="reports-headline">Sales & Orders Audit Report</h2>
            <p className="reports-subhead">
              {restaurant.name} • {restaurant.branchName} • Pure Veg Cafe
            </p>
          </div>
        </div>

        <div className="reports-toolbar-actions">
          <button 
            onClick={refreshData}
            className="reports-action-btn secondary"
            title="Refresh latest orders data"
            id="reports-refresh-btn"
          >
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Printable Report Header (Visible only in print mode) */}
      <div className="printable-report-header print-only">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #231E1B', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.5rem', fontFamily: 'serif' }}>THE COURT OF CRAVINGS</h1>
            <p style={{ margin: '0.2rem 0', fontWeight: 'bold' }}>{restaurant.branchName} • 100% Pure Veg</p>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#555' }}>Sales & Orders Audit Report • Period: {dateRange.toUpperCase()}</p>
          </div>
          <div style={{ textAlign: 'right', fontSize: '0.85rem' }}>
            <p style={{ margin: 0 }}><strong>Generated:</strong> {generatedDate}</p>
            <p style={{ margin: '0.2rem 0' }}><strong>Total Sales:</strong> ₹{metrics.totalRevenue}</p>
            <p style={{ margin: 0 }}><strong>Total Orders:</strong> {metrics.totalOrders}</p>
          </div>
        </div>
      </div>

      {/* Date Range Selection Filter */}
      <div className="reports-filters-bar no-print">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--color-espresso)', fontSize: '0.82rem', fontWeight: '800' }}>
          <Calendar size={15} color="var(--color-gold)" />
          <span>Report Period:</span>
        </div>

        <div className="reports-pill-group">
          {[
            { id: 'today', label: 'Today' },
            { id: 'yesterday', label: 'Yesterday' },
            { id: 'week', label: 'Last 7 Days' },
            { id: 'month', label: 'This Month' },
            { id: 'all', label: 'All Time' },
            { id: 'custom', label: 'Custom Range' }
          ].map(pill => (
            <button
              key={pill.id}
              onClick={() => setDateRange(pill.id)}
              className={`reports-period-pill ${dateRange === pill.id ? 'active' : ''}`}
              id={`filter-pill-${pill.id}`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {dateRange === 'custom' && (
          <div className="reports-custom-dates-wrap">
            <div className="reports-custom-date-field">
              <CalendarDays size={13} color="var(--color-gold)" />
              <span>From:</span>
              <input 
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="reports-date-input"
                id="reports-date-from"
              />
            </div>
            <div className="reports-custom-date-field">
              <span>To:</span>
              <input 
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="reports-date-input"
                id="reports-date-to"
              />
            </div>
            {(customFrom || customTo) && (
              <button 
                onClick={() => { setCustomFrom(''); setCustomTo(''); }}
                className="reports-custom-clear-btn"
                title="Clear date filter"
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* 4 KPI Summary Cards (Grid strictly 4 columns on desktop, 2 on tablet, 1 on mobile) */}
      <div className="reports-kpi-grid">
        <div className="kpi-card revenue-card">
          <div className="kpi-top">
            <span className="kpi-label">TOTAL REVENUE</span>
            <span className="kpi-icon-pill gold">₹</span>
          </div>
          <div className="kpi-value">₹{metrics.totalRevenue.toLocaleString('en-IN')}</div>
          <div className="kpi-sub">From {metrics.totalOrders} {metrics.totalOrders === 1 ? 'order' : 'orders'}</div>
        </div>

        <div className="kpi-card orders-card">
          <div className="kpi-top">
            <span className="kpi-label">TOTAL ORDERS</span>
            <FileSpreadsheet size={16} color="#3B82F6" />
          </div>
          <div className="kpi-value">{metrics.totalOrders}</div>
          <div className="kpi-sub">
            <span style={{ color: '#15803D', fontWeight: '700' }}>{metrics.completedCount} Done</span>
            {metrics.activeCount > 0 && <span> • {metrics.activeCount} In Kitchen</span>}
          </div>
        </div>

        <div className="kpi-card aov-card">
          <div className="kpi-top">
            <span className="kpi-label">AVG ORDER VALUE</span>
            <span className="kpi-icon-pill">AOV</span>
          </div>
          <div className="kpi-value">₹{metrics.avgOrderValue}</div>
          <div className="kpi-sub">Per ticket average</div>
        </div>

        <div className="kpi-card status-card">
          <div className="kpi-top">
            <span className="kpi-label">FULFILLMENT RATE</span>
            <CheckCircle2 size={16} color="#10B981" />
          </div>
          <div className="kpi-value">
            {metrics.totalOrders > 0 ? Math.round((metrics.completedCount / metrics.totalOrders) * 100) : 0}%
          </div>
          <div className="kpi-sub">{metrics.completedCount} of {metrics.totalOrders} completed</div>
        </div>
      </div>

      {/* 3. Daily / Hourly Revenue & Volume Bar Chart */}
      <div className="report-chart-box no-print">
        <div className="chart-header-row">
          <div className="chart-header-info">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <TrendingUp size={16} color="var(--color-gold)" />
              <h3>Revenue & Sales Volume Trend</h3>
            </div>
            <p>
              {dateRange === 'today' || (chartData.length > 0 && chartData[0].key && chartData[0].key.includes('AM'))
                ? 'Hourly sales breakdown for the selected period' 
                : 'Timeline revenue breakdown across transactions'}
            </p>
          </div>

          <div className="chart-quick-stats">
            {chartMetrics.peakItem && chartMetrics.peakItem.revenue > 0 && (
              <div className="chart-stat-chip">
                <span>Peak Period:</span>
                <strong>{chartMetrics.peakItem.label} (₹{chartMetrics.peakItem.revenue.toLocaleString('en-IN')})</strong>
              </div>
            )}
            <div className="chart-stat-chip">
              <span>Average / Slot:</span>
              <strong>₹{chartMetrics.avgRev.toLocaleString('en-IN')}</strong>
            </div>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#78716C', fontSize: '0.85rem' }}>
            No sales activity recorded for this period.
          </div>
        ) : (
          <div className="chart-svg-wrap" onMouseLeave={() => setHoveredBar(null)}>
            <svg viewBox="0 0 800 200" preserveAspectRatio="none">
              <defs>
                <linearGradient id="barGoldGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D4AF37" />
                  <stop offset="100%" stopColor="#8A6D3B" />
                </linearGradient>
                <linearGradient id="barActiveGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#D97706" />
                </linearGradient>
              </defs>

              {/* Reference Grid lines */}
              <line x1="40" y1="30" x2="780" y2="30" stroke="#E7E2DC" strokeDasharray="3 3" />
              <text x="35" y="34" fill="#A8A29E" fontSize="10" textAnchor="end">₹{chartMetrics.maxRev}</text>

              <line x1="40" y1="95" x2="780" y2="95" stroke="#E7E2DC" strokeDasharray="3 3" />
              <text x="35" y="99" fill="#A8A29E" fontSize="10" textAnchor="end">₹{Math.round(chartMetrics.maxRev / 2)}</text>

              <line x1="40" y1="160" x2="780" y2="160" stroke="#D6D3D1" strokeWidth="1" />
              <text x="35" y="164" fill="#A8A29E" fontSize="10" textAnchor="end">₹0</text>

              {/* Render Bars */}
              {(() => {
                const availableWidth = 740;
                const startX = 40;
                const barCount = chartData.length;
                const slotWidth = availableWidth / barCount;
                const barWidth = Math.max(12, Math.min(slotWidth * 0.55, 48));

                return chartData.map((item, idx) => {
                  const xCenter = startX + idx * slotWidth + slotWidth / 2;
                  const x = xCenter - barWidth / 2;
                  const barHeight = chartMetrics.maxRev > 0
                    ? Math.max(4, (item.revenue / chartMetrics.maxRev) * 125)
                    : 4;
                  const y = 160 - barHeight;
                  const isHovered = hoveredBar && hoveredBar.index === idx;

                  return (
                    <g key={item.key || idx}>
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx="4"
                        ry="4"
                        fill={isHovered ? 'url(#barActiveGrad)' : 'url(#barGoldGrad)'}
                        className="chart-bar-rect"
                        onMouseEnter={() => {
                          setHoveredBar({
                            index: idx,
                            label: item.label,
                            revenue: item.revenue,
                            count: item.count,
                            xPercent: (xCenter / 800) * 100,
                            yPx: y
                          });
                        }}
                      />
                      <text
                        x={xCenter}
                        y="180"
                        fill="#57534E"
                        fontSize="10.5"
                        fontWeight="600"
                        textAnchor="middle"
                      >
                        {item.label}
                      </text>
                    </g>
                  );
                });
              })()}
            </svg>

            {hoveredBar && (
              <div 
                className="chart-tooltip-bubble"
                style={{ 
                  left: `${hoveredBar.xPercent}%`, 
                  top: `${(hoveredBar.yPx / 200) * 100}%` 
                }}
              >
                <div className="tooltip-title">{hoveredBar.label}</div>
                <div>₹{hoveredBar.revenue.toLocaleString('en-IN')}</div>
                <div style={{ color: '#D6D3D1', fontSize: '0.68rem' }}>{hoveredBar.count} {hoveredBar.count === 1 ? 'order' : 'orders'}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Two Column Layout: Top Selling Items & Status Overview */}
      <div className="reports-two-col">
        {/* Top Selling Items */}
        <div className="report-box">
          <div className="report-box-head">
            <h3>Top Selling Dishes</h3>
            <span style={{ fontSize: '0.75rem', color: '#78716C', fontWeight: '600' }}>{metrics.topItems.length} unique items sold</span>
          </div>

          {metrics.topItems.length === 0 ? (
            <p style={{ fontSize: '0.82rem', color: '#78716C', padding: '1rem 0' }}>No item sales recorded for this period.</p>
          ) : (
            <div className="top-items-list">
              {metrics.topItems.slice(0, 7).map((item, index) => {
                const percent = Math.round((item.quantity / metrics.maxQty) * 100);
                return (
                  <div key={item.name} className="top-item-row">
                    <div className="top-item-meta">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <span className="item-rank-num">#{index + 1}</span>
                        <strong className="item-rank-name">{item.name}</strong>
                      </div>
                      <div className="item-rank-numbers">
                        <span className="item-qty-tag">{item.quantity} sold</span>
                        <strong className="item-rev-val">₹{item.revenue}</strong>
                      </div>
                    </div>
                    {/* Visual bar */}
                    <div className="item-progress-track">
                      <div className="item-progress-fill" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Order Status Distribution */}
        <div className="report-box">
          <div className="report-box-head">
            <h3>Orders by Status</h3>
            <span style={{ fontSize: '0.75rem', color: '#78716C', fontWeight: '600' }}>Current fulfillment state</span>
          </div>

          <div className="status-bars-list">
            <div className="status-summary-row completed">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <CheckCircle2 size={15} color="#15803D" />
                <span>Completed / Delivered</span>
              </div>
              <strong>{metrics.completedCount} orders</strong>
            </div>

            <div className="status-summary-row ready">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Clock size={15} color="#D97706" />
                <span>Ready for Pickup</span>
              </div>
              <strong>{metrics.readyCount} orders</strong>
            </div>

            <div className="status-summary-row cooking">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <RefreshCw size={15} color="#EA580C" />
                <span>Cooking / Preparing</span>
              </div>
              <strong>{metrics.preparingCount} orders</strong>
            </div>

            <div className="status-summary-row new">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <span className="live-pulse-dot" />
                <span>New / Incoming</span>
              </div>
              <strong>{metrics.newCount} orders</strong>
            </div>
          </div>

          <div style={{ marginTop: '1.25rem', padding: '0.85rem', background: '#F8F6F2', borderRadius: '12px', border: '1px solid #E7E2DC' }}>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#78716C', lineHeight: 1.4 }}>
              💡 <strong>Instant Export:</strong> Click <strong>Download CSV</strong> to open this report directly in Microsoft Excel, Apple Numbers, or Google Sheets.
            </p>
          </div>
        </div>
      </div>

      {/* Detailed Orders Ledger Table */}
      <div className="report-box table-box">
        <div className="report-box-head wrap-mobile">
          <div>
            <h3>Detailed Orders Ledger</h3>
            <span style={{ fontSize: '0.75rem', color: '#78716C', fontWeight: '600' }}>
              Showing {displayOrders.length} of {filteredOrders.length} transactions
            </span>
          </div>

          {/* Search + Export actions */}
          <div className="ledger-head-actions no-print">
            <div className="report-search-bar">
              <Search size={14} color="#78716C" />
              <input 
                type="text"
                placeholder="Search token or item..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="report-search-input"
                id="report-search-input"
              />
            </div>

            <button 
              onClick={handleDownloadCSV}
              className={`reports-action-btn primary ${isExporting ? 'exporting' : ''}`}
              title="Download this statement as Excel/CSV"
              id="download-csv-ledger-btn"
            >
              <Download size={13} />
              <span>{isExporting ? 'Exporting…' : 'Download CSV'}</span>
            </button>

            <button 
              onClick={handlePrint}
              className="reports-action-btn print"
              title="Print or Save statement as PDF"
              id="print-pdf-ledger-btn"
            >
              <Printer size={13} />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        {displayOrders.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#78716C' }}>
            <p>No transactions match the selected filter.</p>
          </div>
        ) : (
          <div className="table-responsive-wrapper">
            <table className="reports-data-table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Date & Time</th>
                  <th>Status</th>
                  <th>Items Ordered</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                  <th className="no-print" style={{ textAlign: 'center', width: '50px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {displayOrders.map(order => {
                  const { date, time } = formatDateTime(order.createdAt);
                  return (
                    <tr 
                      key={order.id}
                      onClick={() => setReceiptOrder(order)}
                      className="clickable-ledger-row"
                      title="Click to view full guest receipt & bill"
                    >
                      <td>
                        <strong className="table-token-badge">#{order.id}</strong>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.8rem', fontWeight: '600' }}>{date}</div>
                        <div style={{ fontSize: '0.72rem', color: '#78716C' }}>{time}</div>
                      </td>
                      <td>
                        <span className={`ticket-status-tag ${order.status}`}>
                          {order.status === 'new' && 'NEW'}
                          {order.status === 'preparing' && 'COOKING'}
                          {order.status === 'ready' && 'READY'}
                          {order.status === 'completed' && 'COMPLETED'}
                        </span>
                      </td>
                      <td>
                        <div className="table-items-summary">
                          {(order.items || []).map((it, idx) => (
                            <span key={idx} className="table-item-pill">
                              <strong>{it.quantity}x</strong> {it.name}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <strong style={{ fontSize: '0.9rem', color: 'var(--color-espresso)' }}>
                          ₹{order.totalAmount}
                        </strong>
                      </td>
                      <td className="no-print" style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setReceiptOrder(order);
                            }}
                            className="table-view-receipt-btn"
                            title="View guest receipt"
                          >
                            Bill
                          </button>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteOrder(order.id);
                            }}
                            className="table-delete-row-btn"
                            title="Delete this order record"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {/* 2. Revenue & Metrics Summary Row (tfoot) */}
              <tfoot>
                <tr className="ledger-summary-row">
                  <td>
                    <strong style={{ fontSize: '0.82rem', letterSpacing: '0.04em' }}>TOTALS ({displayOrders.length})</strong>
                  </td>
                  <td>
                    <div style={{ fontSize: '0.74rem', color: '#57534E', fontWeight: '600' }}>
                      {dateRange === 'custom' 
                        ? (customFrom && customTo ? `${customFrom} to ${customTo}` : 'Custom Filter') 
                        : dateRange.toUpperCase()}
                    </div>
                  </td>
                  <td>
                    <span className="summary-units-tag">
                      {displayOrders.filter(o => o.status === 'completed').length} / {displayOrders.length} Done
                    </span>
                  </td>
                  <td>
                    <span className="summary-units-tag">
                      <strong>
                        {displayOrders.reduce((sum, o) => sum + (o.items || []).reduce((isum, i) => isum + (i.quantity || 1), 0), 0)}
                      </strong> items total
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <strong className="summary-rev-tag">
                      ₹{displayOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0).toLocaleString('en-IN')}
                    </strong>
                  </td>
                  <td className="no-print" style={{ textAlign: 'center', color: '#A8A29E' }}>
                    —
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* 4. Per-Order Receipt / Bill Modal */}
      <ReceiptModal 
        order={receiptOrder}
        restaurant={restaurant}
        onClose={() => setReceiptOrder(null)}
      />

      {/* Back to Diner Menu or Kitchen Footer */}
      <div className="reports-footer-bar no-print">
        <button 
          onClick={onBackToKitchen}
          className="btn-admin-nav"
          style={{ background: 'var(--color-espresso)', color: '#FFFFFF' }}
        >
          <ArrowLeft size={13} />
          <span>Back to Kitchen Feed</span>
        </button>

        <button 
          onClick={onBackToMenu}
          className="btn-admin-nav primary"
        >
          <span>Open Diner Menu</span>
        </button>
      </div>
    </div>
  );
}
