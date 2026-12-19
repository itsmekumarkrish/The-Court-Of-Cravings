import React, { useState, useMemo, useEffect } from 'react';
import {
  Download, Printer, RefreshCw, 
  Calendar, FileSpreadsheet, Search, CheckCircle2, Clock, Trash2,
  X, Bluetooth, AlertCircle, Loader2, TrendingUp, CalendarDays, Building2,
  Banknote, Smartphone
} from 'lucide-react';
import PlatformLogo from './PlatformLogo';
import { getOutletById } from '../services/outletService';
import { getAllOrders, subscribeToOrders, deleteOrder, syncOrdersFromCloud, isHDOrder } from '../services/orderService';
import {
  getLocalDeliveryOrders,
  subscribeToLocalDelivery,
  deleteLocalDeliveryOrder,
  syncDeliveryOrdersFromCloud,
  getOrderPaymentChannel,
  getOrderPaymentLabel,
  isDeliveryOrder
} from '../services/deliverySandboxService';
import { printBusinessReportToThermalPrinter } from '../services/thermalPrinterService';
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
function filterOrders(orders, restaurantId, dateRange, customFrom, customTo, reportMode = 'regular') {
  const now = new Date();
  const todayStr = now.toDateString();
  
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayStr = yesterday.toDateString();

  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  return orders
    .filter(o => o.restaurantId === restaurantId)
    .filter(o => (reportMode === 'hd' ? isHDOrder(o) : !isHDOrder(o)))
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
    .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
}

export default function SalesReport({ 
  currentRestaurantId = 'court-diyanvi'
}) {
  const [orders, setOrders] = useState(() => getAllOrders(currentRestaurantId));
  const [deliveryOrders, setDeliveryOrders] = useState(() => getLocalDeliveryOrders(currentRestaurantId));
  const [reportMode, setReportMode] = useState('regular'); // 'regular' | 'hd'
  const [dateRange, setDateRange] = useState('all'); // 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all'); // 'all' | 'cash' | 'upi' | 'unmarked'
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [isMobileViewport, setIsMobileViewport] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 720px)').matches : false
  ));
  const [chartView, setChartView] = useState('split'); // 'split' | 'total'
  const [isExporting, setIsExporting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isPrintingThermal, setIsPrintingThermal] = useState(false);
  const [thermalStatus, setThermalStatus] = useState('');
  const [thermalError, setThermalError] = useState('');
  const [thermalSuccess, setThermalSuccess] = useState(false);
  const [generatedDate] = useState(() => new Date().toLocaleString('en-IN'));
  const [hoveredBar, setHoveredBar] = useState(null);
  const [receiptOrder, setReceiptOrder] = useState(null);

  const restaurant = useMemo(() => {
    return getOutletById(currentRestaurantId);
  }, [currentRestaurantId]);

  // Subscribe to live order updates (Counter POS + Swiggy / Zomato) so reports stay 100% in sync
  useEffect(() => {
    const unsubscribePos = subscribeToOrders((newOrders) => {
      setOrders(newOrders);
    }, currentRestaurantId);
    const unsubscribeDelivery = subscribeToLocalDelivery(currentRestaurantId, ({ orders: nextDelivery }) => {
      if (Array.isArray(nextDelivery)) {
        setDeliveryOrders(nextDelivery);
      }
    });
  // Kick a fast initial cloud fetch alongside the real-time listener so mobile networks hydrate immediately
    setIsRefreshing(true);
    Promise.all([
      syncOrdersFromCloud(currentRestaurantId),
      syncDeliveryOrdersFromCloud(currentRestaurantId)
    ]).then(([freshPos, freshDelivery]) => {
      if (Array.isArray(freshPos)) setOrders(freshPos);
      if (Array.isArray(freshDelivery)) setDeliveryOrders(freshDelivery);
    }).catch(() => {}).finally(() => {
      setIsRefreshing(false);
    });
    return () => {
      unsubscribePos();
      unsubscribeDelivery();
    };
  }, [currentRestaurantId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 720px)');
    const onChange = (e) => setIsMobileViewport(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Refresh orders from Firebase Cloud RTDB
  const refreshData = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      const [freshPos, freshDelivery] = await Promise.all([
        syncOrdersFromCloud(currentRestaurantId),
        syncDeliveryOrdersFromCloud(currentRestaurantId)
      ]);
      if (Array.isArray(freshPos)) setOrders(freshPos);
      if (Array.isArray(freshDelivery)) setDeliveryOrders(freshDelivery);
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  const validDeliveryOrders = useMemo(() => {
    return deliveryOrders.filter(o => !o.isSampleDemo && o.status !== 'cancelled');
  }, [deliveryOrders]);

  const combinedOrders = useMemo(() => {
    if (reportMode === 'hd' || validDeliveryOrders.length === 0) return orders;
    return [...orders, ...validDeliveryOrders];
  }, [orders, validDeliveryOrders, reportMode]);

  // Filter orders by restaurant, mode (Regular vs COC HD), and selected date range
  const filteredOrders = useMemo(() => {
    return filterOrders(combinedOrders, restaurant.id, dateRange, customFrom, customTo, reportMode);
  }, [combinedOrders, restaurant.id, dateRange, customFrom, customTo, reportMode]);

  const showDeliveryChannels = useMemo(() => {
    return reportMode === 'regular' && (restaurant.id !== 'court-diyanvi' || validDeliveryOrders.length > 0);
  }, [reportMode, restaurant.id, validDeliveryOrders.length]);

  const hdOrdersCount = useMemo(() => {
    return orders.filter(o => o.restaurantId === restaurant.id && isHDOrder(o)).length;
  }, [orders, restaurant.id]);

  // Search & Payment Mode filtered orders
  const displayOrders = useMemo(() => {
    return filteredOrders.filter(o => {
      const channel = getOrderPaymentChannel(o);
      if (paymentFilter === 'cash' && channel !== 'cash') return false;
      if (paymentFilter === 'upi' && channel !== 'upi') return false;
      if (paymentFilter === 'swiggy' && channel !== 'swiggy') return false;
      if (paymentFilter === 'zomato' && channel !== 'zomato') return false;
      if (paymentFilter === 'unmarked' && channel !== 'unmarked') return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const matchToken = String(o.id).toLowerCase().includes(q) || String(o.platformOrderId || '').toLowerCase().includes(q);
      const matchItem = (o.items || []).some(item => item.name.toLowerCase().includes(q));
      const matchStatus = (o.status || '').toLowerCase().includes(q);
      const matchPay = getOrderPaymentLabel(o).toLowerCase().includes(q);
      return matchToken || matchItem || matchStatus || matchPay;
    });
  }, [filteredOrders, searchQuery, paymentFilter]);

  // Totals for currently displayed ledger rows (shared by desktop tfoot and mobile summary)
  const ledgerTotals = useMemo(() => {
    let completedCount = 0;
    let cashRevenue = 0;
    let upiRevenue = 0;
    let swiggyRevenue = 0;
    let zomatoRevenue = 0;
    let totalItems = 0;
    let totalRevenue = 0;

    for (const o of displayOrders) {
      const amt = Number(o.totalAmount) || 0;
      const channel = getOrderPaymentChannel(o);
      totalRevenue += amt;
      if (o.status === 'completed') completedCount += 1;
      if (channel === 'cash') cashRevenue += amt;
      else if (channel === 'upi') upiRevenue += amt;
      else if (channel === 'swiggy') swiggyRevenue += amt;
      else if (channel === 'zomato') zomatoRevenue += amt;
      for (const item of o.items || []) {
        totalItems += item.quantity || 1;
      }
    }

    return { completedCount, cashRevenue, upiRevenue, swiggyRevenue, zomatoRevenue, totalItems, totalRevenue };
  }, [displayOrders]);

  // Summary Metrics (including Cash, UPI, Swiggy & Zomato breakdown)
  const metrics = useMemo(() => {
    const totalOrders = filteredOrders.length;
    const totalRevenue = filteredOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    
    const completedCount = filteredOrders.filter(o => o.status === 'completed').length;
    const preparingCount = filteredOrders.filter(o => o.status === 'preparing').length;
    const newCount = filteredOrders.filter(o => o.status === 'new').length;
    const readyCount = filteredOrders.filter(o => o.status === 'ready').length;

    const cashOrdersList = filteredOrders.filter(o => getOrderPaymentChannel(o) === 'cash');
    const upiOrdersList = filteredOrders.filter(o => getOrderPaymentChannel(o) === 'upi');
    const swiggyOrdersList = filteredOrders.filter(o => getOrderPaymentChannel(o) === 'swiggy');
    const zomatoOrdersList = filteredOrders.filter(o => getOrderPaymentChannel(o) === 'zomato');
    const unmarkedOrdersList = filteredOrders.filter(o => getOrderPaymentChannel(o) === 'unmarked');

    const cashCount = cashOrdersList.length;
    const cashRevenue = cashOrdersList.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const upiCount = upiOrdersList.length;
    const upiRevenue = upiOrdersList.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const swiggyCount = swiggyOrdersList.length;
    const swiggyRevenue = swiggyOrdersList.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const zomatoCount = zomatoOrdersList.length;
    const zomatoRevenue = zomatoOrdersList.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const unmarkedCount = unmarkedOrdersList.length;
    const unmarkedRevenue = unmarkedOrdersList.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

    const recordedRevenue = cashRevenue + upiRevenue + swiggyRevenue + zomatoRevenue;
    const cashSharePct = recordedRevenue > 0 ? Math.round((cashRevenue / recordedRevenue) * 100) : 0;
    const swiggySharePct = recordedRevenue > 0 ? Math.round((swiggyRevenue / recordedRevenue) * 100) : 0;
    const zomatoSharePct = recordedRevenue > 0 ? Math.round((zomatoRevenue / recordedRevenue) * 100) : 0;
    const upiSharePct = recordedRevenue > 0 ? Math.max(0, 100 - cashSharePct - swiggySharePct - zomatoSharePct) : 0;
    const digitalSharePct = recordedRevenue > 0 ? Math.max(0, 100 - cashSharePct) : 0;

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
      cashCount,
      cashRevenue,
      upiCount,
      upiRevenue,
      swiggyCount,
      swiggyRevenue,
      zomatoCount,
      zomatoRevenue,
      unmarkedCount,
      unmarkedRevenue,
      recordedRevenue,
      cashSharePct,
      upiSharePct,
      swiggySharePct,
      zomatoSharePct,
      digitalSharePct,
      topItems,
      maxQty
    };
  }, [filteredOrders]);

  // Compute Daily / Hourly chart distribution data (with Cash, UPI & Aggregator series)
  const chartData = useMemo(() => {
    if (filteredOrders.length === 0) return [];

    const uniqueDates = new Set(
      filteredOrders.map(o => o.createdAt ? new Date(o.createdAt).toDateString() : '')
    );
    const isSingleDay = uniqueDates.size <= 1;

    const addOrderToBucket = (bucket, o) => {
      const rev = Number(o.totalAmount) || 0;
      const ch = getOrderPaymentChannel(o);
      bucket.revenue += rev;
      bucket.count += 1;
      if (ch === 'cash') bucket.cashRevenue += rev;
      else if (ch === 'upi') bucket.upiRevenue += rev;
      else if (ch === 'swiggy') {
        bucket.swiggyRevenue += rev;
        bucket.aggregatorRevenue += rev;
      } else if (ch === 'zomato') {
        bucket.zomatoRevenue += rev;
        bucket.aggregatorRevenue += rev;
      } else {
        bucket.unmarkedRevenue += rev;
      }
    };

    if (isSingleDay) {
      // Group by 2-hour interval slots
      const slots = [
        { label: '8-10 AM', start: 8, end: 10, revenue: 0, cashRevenue: 0, upiRevenue: 0, swiggyRevenue: 0, zomatoRevenue: 0, aggregatorRevenue: 0, unmarkedRevenue: 0, count: 0 },
        { label: '10-12 PM', start: 10, end: 12, revenue: 0, cashRevenue: 0, upiRevenue: 0, swiggyRevenue: 0, zomatoRevenue: 0, aggregatorRevenue: 0, unmarkedRevenue: 0, count: 0 },
        { label: '12-2 PM', start: 12, end: 14, revenue: 0, cashRevenue: 0, upiRevenue: 0, swiggyRevenue: 0, zomatoRevenue: 0, aggregatorRevenue: 0, unmarkedRevenue: 0, count: 0 },
        { label: '2-4 PM', start: 14, end: 16, revenue: 0, cashRevenue: 0, upiRevenue: 0, swiggyRevenue: 0, zomatoRevenue: 0, aggregatorRevenue: 0, unmarkedRevenue: 0, count: 0 },
        { label: '4-6 PM', start: 16, end: 18, revenue: 0, cashRevenue: 0, upiRevenue: 0, swiggyRevenue: 0, zomatoRevenue: 0, aggregatorRevenue: 0, unmarkedRevenue: 0, count: 0 },
        { label: '6-8 PM', start: 18, end: 20, revenue: 0, cashRevenue: 0, upiRevenue: 0, swiggyRevenue: 0, zomatoRevenue: 0, aggregatorRevenue: 0, unmarkedRevenue: 0, count: 0 },
        { label: '8-10 PM', start: 20, end: 22, revenue: 0, cashRevenue: 0, upiRevenue: 0, swiggyRevenue: 0, zomatoRevenue: 0, aggregatorRevenue: 0, unmarkedRevenue: 0, count: 0 },
        { label: '10 PM+', start: 22, end: 24, revenue: 0, cashRevenue: 0, upiRevenue: 0, swiggyRevenue: 0, zomatoRevenue: 0, aggregatorRevenue: 0, unmarkedRevenue: 0, count: 0 }
      ];

      filteredOrders.forEach(o => {
        const hour = o.createdAt ? new Date(o.createdAt).getHours() : 12;
        const slot = slots.find(s => hour >= s.start && hour < s.end) || slots[slots.length - 1];
        addOrderToBucket(slot, o);
      });

      return slots.map(s => ({
        key: s.label,
        label: s.label,
        revenue: s.revenue,
        cashRevenue: s.cashRevenue,
        upiRevenue: s.upiRevenue,
        swiggyRevenue: s.swiggyRevenue,
        zomatoRevenue: s.zomatoRevenue,
        aggregatorRevenue: s.aggregatorRevenue,
        unmarkedRevenue: s.unmarkedRevenue,
        count: s.count
      }));
    } else {
      // Group by Day (YYYY-MM-DD)
      const dayMap = {};
      const sortedAsc = [...filteredOrders].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      sortedAsc.forEach(o => {
        if (!o.createdAt) return;
        const d = new Date(o.createdAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        if (!dayMap[key]) {
          dayMap[key] = { key, label, revenue: 0, cashRevenue: 0, upiRevenue: 0, swiggyRevenue: 0, zomatoRevenue: 0, aggregatorRevenue: 0, unmarkedRevenue: 0, count: 0 };
        }
        addOrderToBucket(dayMap[key], o);
      });
      return Object.values(dayMap);
    }
  }, [filteredOrders]);

  const chartMetrics = useMemo(() => {
    if (chartData.length === 0) return { maxRev: 1, maxSplitRev: 1, peakItem: null, avgRev: 0 };
    const maxRev = Math.max(...chartData.map(d => d.revenue), 100);
    const maxSplitRev = Math.max(
      ...chartData.map(d => Math.max(d.cashRevenue, d.upiRevenue, showDeliveryChannels ? d.aggregatorRevenue : 0)),
      100
    );
    const peakItem = [...chartData].sort((a, b) => b.revenue - a.revenue)[0];
    const totalRev = chartData.reduce((sum, d) => sum + d.revenue, 0);
    const nonZeroBars = chartData.filter(d => d.revenue > 0).length || 1;
    const avgRev = Math.round(totalRev / nonZeroBars);
    return { maxRev, maxSplitRev, peakItem, avgRev };
  }, [chartData, showDeliveryChannels]);

  // Delete an order permanently (e.g. mistake or test order)
  const handleDeleteOrder = (orderOrId) => {
    const targetOrder = typeof orderOrId === 'object' ? orderOrId : combinedOrders.find(o => o.id === orderOrId);
    const targetId = targetOrder?.id || orderOrId;
    if (window.confirm(`Are you sure you want to permanently delete Order #${targetId}?`)) {
      if (isDeliveryOrder(targetOrder)) {
        deleteLocalDeliveryOrder(targetId, currentRestaurantId);
        setDeliveryOrders(getLocalDeliveryOrders(currentRestaurantId));
      } else {
        deleteOrder(targetId, currentRestaurantId);
        setOrders(getAllOrders(currentRestaurantId));
      }
    }
  };

  // Download CSV Report
  const handleDownloadCSV = () => {
    setIsExporting(true);
    try {
      const headers = ['Token #', 'Date', 'Time', 'Status', 'Payment Mode', 'Items Ordered', 'Items Count', 'Total Amount (INR)', 'Notes'];
      
      const rows = filteredOrders.map(o => {
        const { date, time } = formatDateTime(o.createdAt);
        const itemsStr = (o.items || []).map(i => `${i.quantity}x ${i.name}`).join('; ');
        const totalItemsCount = (o.items || []).reduce((acc, i) => acc + (i.quantity || 1), 0);
        const payLabel = getOrderPaymentLabel(o);
        return [
          `#${o.id}`,
          `"${date}"`,
          `"${time}"`,
          `"${(o.status || 'preparing').toUpperCase()}"`,
          `"${payLabel}"`,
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
        `"${restaurant.name.toUpperCase()} - ${reportMode === 'hd' ? 'COC HD HOTEL ACTIVITY' : 'SALES & ORDERS'} REPORT"`,
        `"Cafe:","${restaurant.branchName ? `${restaurant.name} - ${restaurant.branchName}` : restaurant.name}"`,
        `"Report Period:","${periodLabel}"`,
        `"Generated On:","${new Date().toLocaleString('en-IN')}"`,
        `"Total Orders:",${metrics.totalOrders}`,
        `"Total Revenue (INR):",${metrics.totalRevenue}`,
        `"Cash Sales (INR):",${metrics.cashRevenue}`,
        `"UPI Sales (INR):",${metrics.upiRevenue}`,
        ...(showDeliveryChannels ? [
          `"Swiggy Sales (INR):",${metrics.swiggyRevenue}`,
          `"Zomato Sales (INR):",${metrics.zomatoRevenue}`
        ] : []),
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
      const outletSlug = (restaurant.name || 'Outlet').trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Outlet';
      link.href = url;
      link.download = `${outletSlug}_${reportMode === 'hd' ? 'COC_HD_' : ''}Report_${dateRange}_${timestamp}.csv`;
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

  const getThermalPeriodLabel = () => {
    if (dateRange === 'today') return 'TODAY';
    if (dateRange === 'yesterday') return 'YESTERDAY';
    if (dateRange === 'week') return 'LAST 7 DAYS';
    if (dateRange === 'month') return 'THIS MONTH';
    if (dateRange === 'custom') {
      const fmt = (iso) => {
        if (!iso) return 'ANY';
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      };
      return `${fmt(customFrom)} - ${fmt(customTo)}`;
    }
    return 'ALL TIME';
  };

  // Print Business Summary / Day-Wise / Item-Wise history to 58mm Thermal Printer
  const handleThermalPrintReport = async () => {
    setThermalError('');
    setThermalSuccess(false);
    setIsPrintingThermal(true);

    try {
      const resultMsg = await printBusinessReportToThermalPrinter(
        {
          restaurant,
          reportMode,
          periodLabel: getThermalPeriodLabel(),
          filteredOrders,
          metrics
        },
        (status) => setThermalStatus(status)
      );
      setThermalSuccess(true);
      setThermalStatus(typeof resultMsg === 'string' ? resultMsg : 'Business report printed!');
      setTimeout(() => {
        setThermalStatus('');
        setThermalSuccess(false);
      }, 4500);
    } catch (err) {
      if (err?.name === 'NotFoundError' || err?.message?.includes('User cancelled') || err?.message?.includes('No port selected')) {
        setThermalStatus('');
      } else {
        setThermalError(err?.message || 'Could not print business report.');
      }
    } finally {
      setIsPrintingThermal(false);
    }
  };

  return (
    <div className="reports-page-wrapper">
      {/* Clean Single Toolbar */}
      <div className="reports-toolbar-card no-print" style={{ justifyContent: 'flex-start', padding: '0.65rem 1rem' }}>
        <div className="reports-toolbar-actions">
          {restaurant.hasCocHd && (
            <>
              <button
                onClick={() => setReportMode('regular')}
                className={`reports-action-btn ${reportMode === 'regular' ? 'hd-active' : 'hd-toggle'}`}
                title="View Regular Cafe Sales Report"
                id="reports-cafe-btn"
              >
                <span>Cafe</span>
              </button>

              <button
                onClick={() => setReportMode('hd')}
                className={`reports-action-btn ${reportMode === 'hd' ? 'hd-active' : 'hd-toggle'}`}
                title="View all COC HD Hotel activity"
                id="reports-coc-hd-btn"
              >
                <Building2 size={13} />
                <span>{`COC HD (${hdOrdersCount})`}</span>
              </button>
            </>
          )}

          <button 
            onClick={handleThermalPrintReport}
            disabled={isPrintingThermal || filteredOrders.length === 0}
            className="reports-action-btn bluetooth"
            title="Print this business history report on 58mm thermal printer"
            id="reports-thermal-print-btn"
          >
            {isPrintingThermal ? <Loader2 size={13} className="spin-slow" /> : <Bluetooth size={13} />}
            <span>{isPrintingThermal ? 'Printing…' : 'Thermal Print'}</span>
          </button>

          <button 
            onClick={refreshData}
            disabled={isRefreshing}
            className="reports-action-btn secondary"
            title="Refresh latest orders data"
            id="reports-refresh-btn"
          >
            <RefreshCw size={13} className={isRefreshing ? 'spin-icon' : ''} />
            <span>{isRefreshing ? 'Syncing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {(thermalStatus || thermalError) && (
        <div
          className={`receipt-status-banner ${thermalError ? 'error' : thermalSuccess ? 'success' : 'info'} no-print`}
          style={{ margin: 0 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flex: 1 }}>
            {thermalError ? (
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
            ) : thermalSuccess ? (
              <CheckCircle2 size={14} style={{ flexShrink: 0 }} />
            ) : (
              <Loader2 size={14} className="spin-slow" style={{ flexShrink: 0 }} />
            )}
            <span>{thermalError || thermalStatus}</span>
          </div>
          {thermalError && (
            <button
              type="button"
              onClick={() => setThermalError('')}
              style={{ color: 'inherit', fontWeight: '800', fontSize: '0.72rem' }}
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Printable Report Header (Visible only in print mode) */}
      <div className="printable-report-header print-only">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #231E1B', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.5rem', fontFamily: 'serif' }}>{(restaurant.name || 'THE COURT OF CRAVINGS').toUpperCase()}</h1>
            <p style={{ margin: '0.2rem 0', fontWeight: 'bold' }}>{restaurant.tagline || '100% Pure Veg Cafe'}</p>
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
        <div className="reports-filter-head">
          <div className="reports-filter-title">
            <Calendar size={15} color="var(--color-gold)" />
            <span>Report Period:</span>
          </div>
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
              onClick={() => { setDateRange(pill.id); setVisibleLimit(60); }}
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

      {/* 2B. Cash vs. UPI vs. Swiggy / Zomato Payment Analysis & Donut Chart */}
      <div className="payment-analytics-card no-print">
        <div className="payment-analytics-left">
          <div className="payment-analytics-head">
            <div>
              <h3>{showDeliveryChannels ? 'Payment & Aggregator Analysis' : 'Cash vs. Online (UPI) Analysis'}</h3>
              <p>
                {showDeliveryChannels
                  ? 'Counter Cash & UPI compared with Swiggy and Zomato sales'
                  : 'Offline counter cash compared with digital UPI payments'}
              </p>
            </div>
            {metrics.unmarkedCount > 0 && (
              <span className="payment-unmarked-chip">
                {metrics.unmarkedCount} Unmarked (₹{metrics.unmarkedRevenue.toLocaleString('en-IN')})
              </span>
            )}
          </div>

          <div className={`payment-mode-boxes ${showDeliveryChannels ? 'with-aggregators' : ''}`}>
            <div className="payment-mode-box cash">
              <div className="payment-mode-top">
                <span className="payment-mode-tag cash">
                  <Banknote size={13} />
                  <span>CASH (OFFLINE)</span>
                </span>
                <strong className="payment-mode-pct cash">{metrics.cashSharePct}%</strong>
              </div>
              <div className="payment-mode-val">₹{metrics.cashRevenue.toLocaleString('en-IN')}</div>
              <div className="payment-mode-sub">{metrics.cashCount} {metrics.cashCount === 1 ? 'order' : 'orders'}</div>
            </div>

            <div className="payment-mode-box upi">
              <div className="payment-mode-top">
                <span className="payment-mode-tag upi">
                  <Smartphone size={13} />
                  <span>UPI (ONLINE)</span>
                </span>
                <strong className="payment-mode-pct upi">{metrics.upiSharePct}%</strong>
              </div>
              <div className="payment-mode-val">₹{metrics.upiRevenue.toLocaleString('en-IN')}</div>
              <div className="payment-mode-sub">{metrics.upiCount} {metrics.upiCount === 1 ? 'order' : 'orders'}</div>
            </div>

            {showDeliveryChannels && (
              <>
                <div className="payment-mode-box swiggy">
                  <div className="payment-mode-top">
                    <span className="payment-mode-tag swiggy">
                      <PlatformLogo platform="swiggy" size={15} />
                      <span>SWIGGY</span>
                    </span>
                    <strong className="payment-mode-pct swiggy">{metrics.swiggySharePct}%</strong>
                  </div>
                  <div className="payment-mode-val">₹{metrics.swiggyRevenue.toLocaleString('en-IN')}</div>
                  <div className="payment-mode-sub">{metrics.swiggyCount} {metrics.swiggyCount === 1 ? 'order' : 'orders'}</div>
                </div>

                <div className="payment-mode-box zomato">
                  <div className="payment-mode-top">
                    <span className="payment-mode-tag zomato">
                      <PlatformLogo platform="zomato" size={15} />
                      <span>ZOMATO</span>
                    </span>
                    <strong className="payment-mode-pct zomato">{metrics.zomatoSharePct}%</strong>
                  </div>
                  <div className="payment-mode-val">₹{metrics.zomatoRevenue.toLocaleString('en-IN')}</div>
                  <div className="payment-mode-sub">{metrics.zomatoCount} {metrics.zomatoCount === 1 ? 'order' : 'orders'}</div>
                </div>
              </>
            )}
          </div>

          {/* Horizontal Proportion Split Graph */}
          <div className="payment-split-bar-wrap">
            <div className="payment-split-bar" aria-label="Payment channel percentage split">
              {metrics.recordedRevenue === 0 ? (
                <div className="payment-split-empty" />
              ) : (
                <>
                  {metrics.cashRevenue > 0 && (
                    <div
                      className="payment-split-seg cash"
                      style={{ width: `${(metrics.cashRevenue / metrics.recordedRevenue) * 100}%` }}
                      title={`Cash: ₹${metrics.cashRevenue} (${metrics.cashSharePct}%)`}
                    />
                  )}
                  {metrics.upiRevenue > 0 && (
                    <div
                      className="payment-split-seg upi"
                      style={{ width: `${(metrics.upiRevenue / metrics.recordedRevenue) * 100}%` }}
                      title={`UPI: ₹${metrics.upiRevenue} (${metrics.upiSharePct}%)`}
                    />
                  )}
                  {showDeliveryChannels && metrics.swiggyRevenue > 0 && (
                    <div
                      className="payment-split-seg swiggy"
                      style={{ width: `${(metrics.swiggyRevenue / metrics.recordedRevenue) * 100}%` }}
                      title={`Swiggy: ₹${metrics.swiggyRevenue} (${metrics.swiggySharePct}%)`}
                    />
                  )}
                  {showDeliveryChannels && metrics.zomatoRevenue > 0 && (
                    <div
                      className="payment-split-seg zomato"
                      style={{ width: `${(metrics.zomatoRevenue / metrics.recordedRevenue) * 100}%` }}
                      title={`Zomato: ₹${metrics.zomatoRevenue} (${metrics.zomatoSharePct}%)`}
                    />
                  )}
                </>
              )}
            </div>
            <div className="payment-split-legend">
              <span><i className="dot cash" /> Cash {metrics.cashSharePct}%</span>
              <span><i className="dot upi" /> UPI {metrics.upiSharePct}%</span>
              {showDeliveryChannels && (
                <>
                  <span><i className="dot swiggy" /> Swiggy {metrics.swiggySharePct}%</span>
                  <span><i className="dot zomato" /> Zomato {metrics.zomatoSharePct}%</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Visual SVG Donut Graph */}
        <div className="payment-donut-panel">
          {(() => {
            const radius = 44;
            const circumference = 2 * Math.PI * radius;
            const cashArc = metrics.recordedRevenue > 0 ? (metrics.cashRevenue / metrics.recordedRevenue) * circumference : 0;
            const upiArc = metrics.recordedRevenue > 0 ? (metrics.upiRevenue / metrics.recordedRevenue) * circumference : 0;
            const swiggyArc = showDeliveryChannels && metrics.recordedRevenue > 0 ? (metrics.swiggyRevenue / metrics.recordedRevenue) * circumference : 0;
            const zomatoArc = showDeliveryChannels && metrics.recordedRevenue > 0 ? (metrics.zomatoRevenue / metrics.recordedRevenue) * circumference : 0;

            return (
              <div className="payment-donut-wrap">
                <svg viewBox="0 0 120 120" className="payment-donut-svg">
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke="#ECE7DF"
                    strokeWidth="16"
                  />
                  {metrics.recordedRevenue > 0 && (
                    <>
                      <circle
                        cx="60"
                        cy="60"
                        r={radius}
                        fill="none"
                        stroke="#15803D"
                        strokeWidth="16"
                        strokeDasharray={`${cashArc} ${circumference}`}
                        strokeDashoffset="0"
                        transform="rotate(-90 60 60)"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r={radius}
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth="16"
                        strokeDasharray={`${upiArc} ${circumference}`}
                        strokeDashoffset={-cashArc}
                        transform="rotate(-90 60 60)"
                      />
                      {swiggyArc > 0 && (
                        <circle
                          cx="60"
                          cy="60"
                          r={radius}
                          fill="none"
                          stroke="#EA580C"
                          strokeWidth="16"
                          strokeDasharray={`${swiggyArc} ${circumference}`}
                          strokeDashoffset={-(cashArc + upiArc)}
                          transform="rotate(-90 60 60)"
                        />
                      )}
                      {zomatoArc > 0 && (
                        <circle
                          cx="60"
                          cy="60"
                          r={radius}
                          fill="none"
                          stroke="#DC2626"
                          strokeWidth="16"
                          strokeDasharray={`${zomatoArc} ${circumference}`}
                          strokeDashoffset={-(cashArc + upiArc + swiggyArc)}
                          transform="rotate(-90 60 60)"
                        />
                      )}
                    </>
                  )}
                </svg>
                <div className="payment-donut-center">
                  <span>{metrics.recordedRevenue > 0 ? `${showDeliveryChannels ? metrics.digitalSharePct : metrics.upiSharePct}%` : '—'}</span>
                  <small>{metrics.recordedRevenue > 0 ? (showDeliveryChannels ? 'Non-Cash' : 'UPI Share') : 'No Data'}</small>
                </div>
              </div>
            );
          })()}
          <div className="payment-donut-caption">
            Recorded Split: ₹{metrics.recordedRevenue.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* 3. Daily / Hourly Revenue & Channel Comparison Bar Graph */}
      <div className="report-chart-box no-print">
        <div className="chart-header-row">
          <div className="chart-header-info">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <TrendingUp size={16} color="var(--color-gold)" />
              <h3>{showDeliveryChannels ? 'Revenue & Channel Split Trend' : 'Revenue & Cash vs. UPI Trend'}</h3>
            </div>
            <p>
              {dateRange === 'today' || (chartData.length > 0 && chartData[0].key && chartData[0].key.includes('AM'))
                ? 'Hourly channel breakdown' 
                : 'Daily channel comparison'}
            </p>
          </div>

          <div className="chart-quick-stats">
            <div className="chart-mode-toggle" role="group" aria-label="Chart comparison mode">
              <button
                type="button"
                className={`chart-mode-btn ${chartView === 'split' ? 'active' : ''}`}
                onClick={() => setChartView('split')}
              >
                {showDeliveryChannels ? 'By Channel' : 'Cash vs UPI'}
              </button>
              <button
                type="button"
                className={`chart-mode-btn ${chartView === 'total' ? 'active' : ''}`}
                onClick={() => setChartView('total')}
              >
                Total Sales
              </button>
            </div>
            {chartMetrics.peakItem && chartMetrics.peakItem.revenue > 0 && (
              <div className="chart-stat-chip">
                <span>Peak:</span>
                <strong>{chartMetrics.peakItem.label} (₹{chartMetrics.peakItem.revenue.toLocaleString('en-IN')})</strong>
              </div>
            )}
          </div>
        </div>

        {chartView === 'split' && (
          <div className="chart-split-legend">
            <span><i className="dot cash" /> Cash (Offline)</span>
            <span><i className="dot upi" /> UPI (Online)</span>
            {showDeliveryChannels && (
              <span><i className="dot swiggy" /> Swiggy / Zomato</span>
            )}
          </div>
        )}

        {chartData.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#78716C', fontSize: '0.85rem' }}>
            No sales activity recorded for this period.
          </div>
        ) : (
          <div className="chart-responsive-wrap" onMouseLeave={() => setHoveredBar(null)}>
            {/* Crisp Y-Axis Labels (never stretched or squished on mobile) */}
            {(() => {
              const axisMax = chartView === 'split' ? chartMetrics.maxSplitRev : chartMetrics.maxRev;
              return (
                <>
                  <div className="chart-yaxis-col">
                    <span>₹{axisMax.toLocaleString('en-IN')}</span>
                    <span>₹{Math.round(axisMax / 2).toLocaleString('en-IN')}</span>
                    <span>₹0</span>
                  </div>

                  {/* Plot Grid & Bars */}
                  <div className="chart-plot-scroll">
                    <div className="chart-plot-area">
                      <div className="chart-grid-lines" aria-hidden="true">
                        <div className="chart-grid-line" />
                        <div className="chart-grid-line" />
                        <div className="chart-grid-line baseline" />
                      </div>

                      <div className="chart-bars-row">
                        {chartData.map((item, idx) => {
                          const heightPct = axisMax > 0
                            ? Math.max(3, Math.round((item.revenue / axisMax) * 1000) / 10)
                            : 3;
                          const cashPct = axisMax > 0
                            ? (item.cashRevenue > 0 ? Math.max(4, Math.round((item.cashRevenue / axisMax) * 1000) / 10) : 2)
                            : 2;
                          const upiPct = axisMax > 0
                            ? (item.upiRevenue > 0 ? Math.max(4, Math.round((item.upiRevenue / axisMax) * 1000) / 10) : 2)
                            : 2;
                          const aggPct = axisMax > 0
                            ? (item.aggregatorRevenue > 0 ? Math.max(4, Math.round((item.aggregatorRevenue / axisMax) * 1000) / 10) : 2)
                            : 2;
                          const topBarPct = chartView === 'split'
                            ? Math.max(cashPct, upiPct, showDeliveryChannels ? aggPct : 0)
                            : heightPct;
                          const isHovered = hoveredBar && hoveredBar.index === idx;

                          return (
                            <div
                              key={item.key || idx}
                              className={`chart-bar-col ${isHovered ? 'active' : ''}`}
                              onMouseEnter={() => setHoveredBar({ index: idx, ...item })}
                              onClick={() => setHoveredBar(isHovered ? null : { index: idx, ...item })}
                            >
                              <div className="chart-bar-track">
                                {isHovered && (
                                  <div
                                    className="chart-tooltip-bubble"
                                    style={
                                      topBarPct > 65
                                        ? { top: '6px', bottom: 'auto' }
                                        : { bottom: `${Math.min(topBarPct + 5, 65)}%`, top: 'auto' }
                                    }
                                  >
                                    <div className="tooltip-title">{item.label}</div>
                                    <div>Total: ₹{item.revenue.toLocaleString('en-IN')}</div>
                                    <div style={{ color: '#86EFAC', fontSize: '0.68rem' }}>
                                      Cash: ₹{item.cashRevenue.toLocaleString('en-IN')}
                                    </div>
                                    <div style={{ color: '#93C5FD', fontSize: '0.68rem' }}>
                                      UPI: ₹{item.upiRevenue.toLocaleString('en-IN')}
                                    </div>
                                    {showDeliveryChannels && (
                                      <>
                                        <div style={{ color: '#FDBA74', fontSize: '0.68rem' }}>
                                          Swiggy: ₹{item.swiggyRevenue.toLocaleString('en-IN')}
                                        </div>
                                        <div style={{ color: '#FCA5A5', fontSize: '0.68rem' }}>
                                          Zomato: ₹{item.zomatoRevenue.toLocaleString('en-IN')}
                                        </div>
                                      </>
                                    )}
                                  </div>
                                )}
                                {chartView === 'split' ? (
                                  <div className="chart-dual-bars">
                                    <div
                                      className={`chart-bar-column cash ${item.cashRevenue === 0 ? 'empty' : ''}`}
                                      style={{ height: `${cashPct}%` }}
                                    />
                                    <div
                                      className={`chart-bar-column upi ${item.upiRevenue === 0 ? 'empty' : ''}`}
                                      style={{ height: `${upiPct}%` }}
                                    />
                                    {showDeliveryChannels && (
                                      <div
                                        className={`chart-bar-column aggregator ${item.aggregatorRevenue === 0 ? 'empty' : ''}`}
                                        style={{ height: `${aggPct}%` }}
                                      />
                                    )}
                                  </div>
                                ) : (
                                  <div
                                    className="chart-bar-column"
                                    style={{ height: `${heightPct}%` }}
                                  />
                                )}
                              </div>
                              <span className="chart-bar-xlabel">{item.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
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

          {/* Search + Payment Filter + Export actions */}
          <div className="ledger-head-actions no-print">
            <div className="ledger-pay-filters">
              {[
                { id: 'all', label: 'All' },
                { id: 'cash', label: 'Cash' },
                { id: 'upi', label: 'UPI' },
                ...(showDeliveryChannels ? [
                  { id: 'swiggy', label: 'Swiggy' },
                  { id: 'zomato', label: 'Zomato' }
                ] : []),
                { id: 'unmarked', label: 'Unmarked' }
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => { setPaymentFilter(p.id); setVisibleLimit(60); }}
                  className={`reports-period-pill ${paymentFilter === p.id ? 'active' : ''}`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="report-search-bar">
              <Search size={14} color="#78716C" />
              <input 
                type="text"
                placeholder="Search token or item..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setVisibleLimit(60); }}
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
          <>
            {!isMobileViewport && (
            /* Desktop / Tablet Full Table (and Print Layout) */
            <div className="table-responsive-wrapper ledger-desktop-table">
              <table className="reports-data-table">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Date & Time</th>
                    <th>Status</th>
                    <th>Payment</th>
                    <th>Items Ordered</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                    <th className="no-print" style={{ textAlign: 'center', width: '50px' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {displayOrders.slice(0, visibleLimit).map((order, idx) => {
                    const { date, time } = formatDateTime(order.createdAt);
                    return (
                      <tr 
                        key={order._fbKey || `${isDeliveryOrder(order) ? 'dlv' : 'pos'}-${order.id}-${order.createdAt || ''}-${idx}`}
                        onClick={() => setReceiptOrder(order)}
                        className="clickable-ledger-row"
                        title="Click to view full guest receipt & bill"
                      >
                        <td>
                          <strong className="table-token-badge">{order.id}</strong>
                        </td>
                        <td>
                          <div style={{ fontSize: '0.8rem', fontWeight: '600', whiteSpace: 'nowrap' }}>{date}</div>
                          <div style={{ fontSize: '0.72rem', color: '#78716C', whiteSpace: 'nowrap' }}>{time}</div>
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
                          <span className={`ledger-pay-badge ${getOrderPaymentChannel(order)}`}>
                            {getOrderPaymentLabel(order)}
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
                                handleDeleteOrder(order);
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
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <strong style={{ fontSize: '0.82rem', letterSpacing: '0.04em' }}>TOTALS ({displayOrders.length})</strong>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ fontSize: '0.74rem', color: '#57534E', fontWeight: '600' }}>
                        {dateRange === 'custom' 
                          ? (customFrom && customTo ? `${customFrom} to ${customTo}` : 'Custom Filter') 
                          : dateRange.toUpperCase()}
                      </div>
                    </td>
                    <td>
                      <span className="summary-units-tag">
                        {ledgerTotals.completedCount} / {displayOrders.length} Done
                      </span>
                    </td>
                    <td>
                      <div className="ledger-summary-pay-split">
                        <span className="ledger-pay-badge cash">
                          Cash ₹{ledgerTotals.cashRevenue.toLocaleString('en-IN')}
                        </span>
                        <span className="ledger-pay-badge upi">
                          UPI ₹{ledgerTotals.upiRevenue.toLocaleString('en-IN')}
                        </span>
                        {showDeliveryChannels && ledgerTotals.swiggyRevenue > 0 && (
                          <span className="ledger-pay-badge swiggy">
                            Swiggy ₹{ledgerTotals.swiggyRevenue.toLocaleString('en-IN')}
                          </span>
                        )}
                        {showDeliveryChannels && ledgerTotals.zomatoRevenue > 0 && (
                          <span className="ledger-pay-badge zomato">
                            Zomato ₹{ledgerTotals.zomatoRevenue.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="summary-units-tag">
                        <strong>{ledgerTotals.totalItems}</strong> items total
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <strong className="summary-rev-tag">
                        ₹{ledgerTotals.totalRevenue.toLocaleString('en-IN')}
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

            {isMobileViewport && (
            /* Mobile Card Ledger (<= 720px): all info & actions visible without horizontal clipping */
            <div className="ledger-mobile-cards no-print">
              {displayOrders.slice(0, visibleLimit).map((order, idx) => {
                const { date, time } = formatDateTime(order.createdAt);
                return (
                  <div
                    key={order._fbKey || `${isDeliveryOrder(order) ? 'dlv' : 'pos'}-${order.id}-${order.createdAt || ''}-${idx}`}
                    className="ledger-mobile-card"
                    onClick={() => setReceiptOrder(order)}
                  >
                    <div className="ledger-mobile-top">
                      <div className="ledger-mobile-meta">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <strong className="table-token-badge">{order.id}</strong>
                          <span className={`ticket-status-tag ${order.status}`}>
                            {order.status === 'new' && 'NEW'}
                            {order.status === 'preparing' && 'COOKING'}
                            {order.status === 'ready' && 'READY'}
                            {order.status === 'completed' && 'COMPLETED'}
                          </span>
                          <span className={`ledger-pay-badge ${getOrderPaymentChannel(order)}`}>
                            {getOrderPaymentLabel(order)}
                          </span>
                        </div>
                        <span className="ledger-mobile-datetime">{date} • {time}</span>
                      </div>

                      <div className="ledger-mobile-actions" onClick={(e) => e.stopPropagation()}>
                        <strong className="ledger-mobile-total">₹{order.totalAmount}</strong>
                        <button
                          onClick={() => setReceiptOrder(order)}
                          className="table-view-receipt-btn"
                          title="View guest receipt"
                        >
                          Bill
                        </button>
                        <button
                          onClick={() => handleDeleteOrder(order)}
                          className="table-delete-row-btn"
                          title="Delete this order record"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="table-items-summary">
                      {(order.items || []).map((it, idx) => (
                        <span key={idx} className="table-item-pill">
                          <strong>{it.quantity}x</strong> {it.name}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}

              <div className="ledger-mobile-summary">
                <div>
                  <strong style={{ fontSize: '0.8rem', color: 'var(--color-espresso)' }}>
                    TOTALS ({displayOrders.length} orders)
                  </strong>
                  <div style={{ fontSize: '0.7rem', color: '#57534E', fontWeight: '600', marginTop: '0.15rem' }}>
                    {ledgerTotals.completedCount} Done • {ledgerTotals.totalItems} items
                  </div>
                </div>
                <strong className="summary-rev-tag">
                  ₹{ledgerTotals.totalRevenue.toLocaleString('en-IN')}
                </strong>
              </div>
            </div>
            )}

            {displayOrders.length > visibleLimit && (
              <div className="no-print" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.65rem', padding: '0.9rem 0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setVisibleLimit(prev => prev + 100)}
                  className="reports-action-btn secondary"
                  id="ledger-show-more-btn"
                >
                  <span>Show More ({displayOrders.length - visibleLimit} remaining)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleLimit(displayOrders.length)}
                  className="reports-action-btn secondary"
                  id="ledger-show-all-btn"
                >
                  <span>Load All ({displayOrders.length})</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* 4. Per-Order Receipt / Bill Modal */}
      {receiptOrder && (
        <ReceiptModal 
          order={combinedOrders.find(o => (
            receiptOrder._fbKey && o._fbKey
              ? o._fbKey === receiptOrder._fbKey
              : o.id === receiptOrder.id && o.createdAt === receiptOrder.createdAt && isDeliveryOrder(o) === isDeliveryOrder(receiptOrder)
          )) || receiptOrder}
          restaurant={restaurant}
          onClose={() => setReceiptOrder(null)}
          onOrderUpdated={() => setOrders(getAllOrders(currentRestaurantId))}
        />
      )}

      {/* Unit Attribution Footer */}
      <footer className="reports-footer-bar reports-unit-footer no-print">
        <div className="reports-footer-brand">
          {(restaurant.logo || restaurant.logoWhite) && (
            <img
              src={restaurant.logo || restaurant.logoWhite}
              alt={restaurant.name}
              className="reports-footer-cafe-logo"
            />
          )}
          <strong>{restaurant.name.toUpperCase()}</strong>
          <span className="reports-footer-sep" aria-hidden="true">•</span>
          <span>Sales &amp; Orders Audit</span>
        </div>
        <div className="reports-unit-badge">
          <img
            src="/myfoodcart-circle.jpg"
            alt="Myfoodcart"
            className="reports-unit-badge-logo"
          />
          <span>
            A Unit of <strong>Myfoodcart</strong>
          </span>
        </div>
      </footer>
    </div>
  );
}
