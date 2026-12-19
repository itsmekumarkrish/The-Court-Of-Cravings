import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Building2, Plus, Settings, RefreshCw, Lock, Download,
  Calendar, CalendarDays, X, CheckCircle2, ChefHat, BarChart3,
  FileText, UtensilsCrossed, QrCode, ShoppingBag, Pencil, Trash2,
  Upload, Loader2, Copy, Check, TrendingUp, Banknote, Smartphone,
  Menu, ChevronRight, ChevronDown, ChevronUp, Award, ArrowUpRight, ArrowDownRight, Clock
} from 'lucide-react';
import {
  getAllOrders, subscribeToOrders, syncOrdersFromCloud, isHDOrder
} from '../services/orderService';
import {
  subscribeToAllDeliveryOrders,
  syncAllDeliveryOrdersFromCloud,
  getOrderPaymentChannel,
  getOrderPaymentLabel,
  isDeliveryOrder
} from '../services/deliverySandboxService';
import {
  getOutlets, getCompanyConfig, subscribeToCompanyAndOutlets,
  syncCompanyAndOutletsFromCloud, createOutlet, updateOutlet,
  deleteOutlet, updateCompanyConfig, PRIMARY_OUTLET, DEFAULT_TAKE_ORDER_PIN,
  OUTLET_PERMISSION_VIEWS, getDefaultOutletPermissions, normalizeOutletPermissions
} from '../services/outletService';
import { copyMenuToOutlet, compressImageToDataUrl } from '../services/menuService';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { syncAppAndCloudData } from '../utils/appSync';

function filterPeriodOrders(orders, dateRange, customFrom, customTo) {
  const now = new Date();
  const todayStr = now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayStr = yesterday.toDateString();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  return orders.filter(o => {
    if (!o.createdAt) return true;
    const oDate = new Date(o.createdAt);
    if (dateRange === 'today') return oDate.toDateString() === todayStr;
    if (dateRange === 'yesterday') return oDate.toDateString() === yesterdayStr;
    if (dateRange === 'week') return oDate >= sevenDaysAgo;
    if (dateRange === 'month') return oDate >= firstDayOfMonth;
    if (dateRange === 'custom') {
      if (customFrom) {
        const [fy, fm, fd] = customFrom.split('-').map(Number);
        if (oDate < new Date(fy, fm - 1, fd, 0, 0, 0, 0)) return false;
      }
      if (customTo) {
        const [ty, tm, td] = customTo.split('-').map(Number);
        if (oDate > new Date(ty, tm - 1, td, 23, 59, 59, 999)) return false;
      }
      return true;
    }
    return true;
  });
}

function getPreviousPeriodStats(byMode, dateRange) {
  const now = new Date();
  let prevOrders = [];
  let label = '';

  if (dateRange === 'today') {
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yStr = yest.toDateString();
    prevOrders = byMode.filter(o => o.createdAt && new Date(o.createdAt).toDateString() === yStr);
    label = 'vs yesterday';
  } else if (dateRange === 'week') {
    const start = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const end = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    prevOrders = byMode.filter(o => {
      if (!o.createdAt) return false;
      const d = new Date(o.createdAt);
      return d >= start && d < end;
    });
    label = 'vs prior 7d';
  } else if (dateRange === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 1);
    prevOrders = byMode.filter(o => {
      if (!o.createdAt) return false;
      const d = new Date(o.createdAt);
      return d >= start && d < end;
    });
    label = 'vs last month';
  }

  const prevRevenue = prevOrders.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);
  return { label, prevRevenue, prevOrdersCount: prevOrders.length };
}

export default function MasterDashboard({
  onOpenOutletView,
  onLockMaster
}) {
  const [companyConfig, setCompanyConfig] = useState(() => getCompanyConfig());
  const [outlets, setOutlets] = useState(() => getOutlets({ includeInactive: true }));
  const [orders, setOrders] = useState(() => getAllOrders());
  const [deliveryOrders, setDeliveryOrders] = useState([]);
  const [dateRange, setDateRange] = useState('today');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [includeHdInTotals, setIncludeHdInTotals] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncingApp, setIsSyncingApp] = useState(false);
  const [copiedOutletId, setCopiedOutletId] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [isMobileMasterMenuOpen, setIsMobileMasterMenuOpen] = useState(false);
  const [expandedOutletId, setExpandedOutletId] = useState(null);
  const [showAnalyticsPanel, setShowAnalyticsPanel] = useState(true);
  const [activeTrendIdx, setActiveTrendIdx] = useState(null);
  const { canShowInstall, triggerInstall } = usePwaInstall();

  // Create / Edit Outlet Modal
  const [isOutletModalOpen, setIsOutletModalOpen] = useState(false);
  const [editingOutlet, setEditingOutlet] = useState(null);
  const [outletName, setOutletName] = useState('');
  const [outletTagline, setOutletTagline] = useState('');
  const [outletBranchName, setOutletBranchName] = useState('');
  const [outletPhone, setOutletPhone] = useState('');
  const [outletAddress, setOutletAddress] = useState('');
  const [outletGstin, setOutletGstin] = useState('');
  const [outletPin, setOutletPin] = useState('');
  const [outletTakeOrderPin, setOutletTakeOrderPin] = useState(DEFAULT_TAKE_ORDER_PIN);
  const [outletDefaultView, setOutletDefaultView] = useState('pos');
  const [outletPermissions, setOutletPermissions] = useState(() =>
    getDefaultOutletPermissions('__new__', 'pos')
  );
  const [outletLogo, setOutletLogo] = useState('');
  const [outletIsActive, setOutletIsActive] = useState(true);
  const [starterMenuSourceId, setStarterMenuSourceId] = useState('');
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [isSavingOutlet, setIsSavingOutlet] = useState(false);
  const [outletFormError, setOutletFormError] = useState('');
  const logoInputRef = useRef(null);

  // Company Settings Modal (Company Name & Master Password)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsCompanyName, setSettingsCompanyName] = useState('');
  const [settingsCompanyLogo, setSettingsCompanyLogo] = useState('/myfoodcart-square.jpg');
  const [isProcessingCompanyLogo, setIsProcessingCompanyLogo] = useState(false);
  const [currentMasterInput, setCurrentMasterInput] = useState('');
  const [newMasterPassword, setNewMasterPassword] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const companyLogoInputRef = useRef(null);

  useEffect(() => {
    const unsubOrders = subscribeToOrders((nextOrders) => setOrders(nextOrders));
    const unsubDelivery = subscribeToAllDeliveryOrders((nextDelivery) => setDeliveryOrders(nextDelivery));
    const unsubCompany = subscribeToCompanyAndOutlets(
      (nextOutlets) => setOutlets(nextOutlets),
      (nextConfig) => setCompanyConfig(nextConfig)
    );
    Promise.all([
      syncOrdersFromCloud(),
      syncAllDeliveryOrdersFromCloud()
    ]).then(([freshOrders, freshDelivery]) => {
      if (Array.isArray(freshOrders)) setOrders(freshOrders);
      if (Array.isArray(freshDelivery)) setDeliveryOrders(freshDelivery);
    }).catch(() => {});
    return () => {
      unsubOrders();
      unsubDelivery();
      unsubCompany();
    };
  }, []);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const handleRefreshAll = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      const result = await Promise.race([
        Promise.all([
          syncOrdersFromCloud(),
          syncAllDeliveryOrdersFromCloud(),
          syncCompanyAndOutletsFromCloud()
        ]),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Sync timed out')), 12000))
      ]);
      const [freshOrders, freshDelivery, syncedMeta] = result;
      setOrders(freshOrders);
      setDeliveryOrders(freshDelivery);
      setOutlets(syncedMeta.outlets);
      setCompanyConfig(syncedMeta.company);
    } catch (err) {
      console.warn('Master refresh note:', err?.message || err);
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  const allCombinedOrders = useMemo(() => {
    const validDelivery = deliveryOrders.filter(o => !o.isSampleDemo && o.status !== 'cancelled');
    if (validDelivery.length === 0) return orders;
    const seen = new Set();
    const merged = [];
    for (const o of [...orders, ...validDelivery]) {
      const key = `${isDeliveryOrder(o) ? 'dlv' : 'pos'}-${o.restaurantId || 'root'}-${o.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(o);
      }
    }
    return merged;
  }, [orders, deliveryOrders]);

  const scopedOrders = useMemo(() => {
    const validOutletIds = new Set(outlets.map(o => o.id));
    const byMode = allCombinedOrders
      .filter(o => validOutletIds.has(o.restaurantId || PRIMARY_OUTLET.id))
      .filter(o => (includeHdInTotals ? true : !isHDOrder(o)));
    return filterPeriodOrders(byMode, dateRange, customFrom, customTo);
  }, [allCombinedOrders, outlets, includeHdInTotals, dateRange, customFrom, customTo]);

  const previousPeriodComparison = useMemo(() => {
    const validOutletIds = new Set(outlets.map(o => o.id));
    const byMode = allCombinedOrders
      .filter(o => validOutletIds.has(o.restaurantId || PRIMARY_OUTLET.id))
      .filter(o => (includeHdInTotals ? true : !isHDOrder(o)));
    return getPreviousPeriodStats(byMode, dateRange);
  }, [allCombinedOrders, outlets, includeHdInTotals, dateRange]);

  const companyMetrics = useMemo(() => {
    let totalRevenue = 0;
    let totalOrders = scopedOrders.length;
    let cashRevenue = 0;
    let cashCount = 0;
    let upiRevenue = 0;
    let upiCount = 0;
    let swiggyRevenue = 0;
    let swiggyCount = 0;
    let zomatoRevenue = 0;
    let zomatoCount = 0;
    let unmarkedCount = 0;
    let unmarkedRevenue = 0;
    let qrOrdersCount = 0;
    let qrRevenue = 0;
    let posOrdersCount = 0;
    let posRevenue = 0;
    let completedCount = 0;
    let inKitchenCount = 0;

    scopedOrders.forEach(o => {
      const amt = Number(o.totalAmount) || 0;
      const ch = getOrderPaymentChannel(o);
      totalRevenue += amt;
      if (ch === 'cash') {
        cashRevenue += amt;
        cashCount += 1;
      } else if (ch === 'upi') {
        upiRevenue += amt;
        upiCount += 1;
      } else if (ch === 'swiggy') {
        swiggyRevenue += amt;
        swiggyCount += 1;
      } else if (ch === 'zomato') {
        zomatoRevenue += amt;
        zomatoCount += 1;
      } else {
        unmarkedCount += 1;
        unmarkedRevenue += amt;
      }
      if (o.orderSource === 'cafe-pos' || isDeliveryOrder(o)) {
        posOrdersCount += 1;
        posRevenue += amt;
      } else {
        qrOrdersCount += 1;
        qrRevenue += amt;
      }
      if (o.status === 'completed') completedCount += 1;
      else inKitchenCount += 1;
    });

    const recorded = cashRevenue + upiRevenue + swiggyRevenue + zomatoRevenue;
    const cashSharePct = recorded > 0 ? Math.round((cashRevenue / recorded) * 100) : 0;
    const upiSharePct = recorded > 0 ? Math.round(((upiRevenue + swiggyRevenue + zomatoRevenue) / recorded) * 100) : 0;
    const qrSharePct = totalOrders > 0 ? Math.round((qrOrdersCount / totalOrders) * 100) : 0;
    const posSharePct = totalOrders > 0 ? 100 - qrSharePct : 0;

    const calcDeltaPct = (curr, prev) => {
      if (!previousPeriodComparison.label) return null;
      if (prev === 0 && curr === 0) return 0;
      if (prev === 0) return 100;
      return Math.round(((curr - prev) / prev) * 100);
    };

    return {
      totalRevenue,
      totalOrders,
      avgOrderValue: totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0,
      cashRevenue,
      cashCount,
      upiRevenue,
      upiCount,
      swiggyRevenue,
      swiggyCount,
      zomatoRevenue,
      zomatoCount,
      digitalRevenue: upiRevenue + swiggyRevenue + zomatoRevenue,
      digitalCount: upiCount + swiggyCount + zomatoCount,
      unmarkedCount,
      unmarkedRevenue,
      qrOrdersCount,
      qrRevenue,
      qrSharePct,
      posOrdersCount,
      posRevenue,
      posSharePct,
      cashSharePct,
      upiSharePct,
      completedCount,
      inKitchenCount,
      activeOutletsCount: outlets.filter(o => o.isActive !== false).length,
      compareLabel: previousPeriodComparison.label,
      revDeltaPct: calcDeltaPct(totalRevenue, previousPeriodComparison.prevRevenue),
      ordersDeltaPct: calcDeltaPct(totalOrders, previousPeriodComparison.prevOrdersCount)
    };
  }, [scopedOrders, outlets, previousPeriodComparison]);

  const masterAnalytics = useMemo(() => {
    const outletNameMap = {};
    outlets.forEach(o => { outletNameMap[o.id] = o.name; });

    // Top Selling Dishes across all outlets
    const dishMap = {};
    scopedOrders.forEach(o => {
      const restId = o.restaurantId || PRIMARY_OUTLET.id;
      const orderOutletName = outletNameMap[restId] || 'Outlet';
      (o.items || []).forEach(it => {
        const name = it.name || 'Item';
        const qty = Number(it.quantity) || 1;
        const unitPrice = Number(it.price) || 0;
        const key = `${restId}::${name}`;
        if (!dishMap[key]) {
          dishMap[key] = { key, name, outletName: orderOutletName, qty: 0, revenue: 0 };
        }
        dishMap[key].qty += qty;
        dishMap[key].revenue += unitPrice * qty;
      });
    });

    const topDishes = Object.values(dishMap)
      .sort((a, b) => (b.revenue !== a.revenue ? b.revenue - a.revenue : b.qty - a.qty))
      .slice(0, 6);

    // Revenue Trend (Hourly for Today/Yesterday, Daily for multi-day views)
    const isHourlyMode = dateRange === 'today' || dateRange === 'yesterday';
    let trendBuckets = [];

    if (isHourlyMode) {
      const hourBuckets = {};
      scopedOrders.forEach(o => {
        if (!o.createdAt) return;
        const hr = new Date(o.createdAt).getHours();
        if (!hourBuckets[hr]) hourBuckets[hr] = { revenue: 0, orders: 0 };
        hourBuckets[hr].revenue += Number(o.totalAmount) || 0;
        hourBuckets[hr].orders += 1;
      });

      const activeHours = Object.keys(hourBuckets).map(Number);
      const minHr = activeHours.length > 0 ? Math.min(10, ...activeHours) : 10;
      const maxHr = activeHours.length > 0 ? Math.max(22, ...activeHours) : 22;

      for (let h = minHr; h <= maxHr; h++) {
        const hr12 = h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`;
        const next12 = h + 1 === 24 ? '12a' : h + 1 < 12 ? `${h + 1}a` : h + 1 === 12 ? '12p' : `${h + 1 - 12}p`;
        const entry = hourBuckets[h] || { revenue: 0, orders: 0 };
        trendBuckets.push({
          key: `h-${h}`,
          shortLabel: hr12,
          fullLabel: `${hr12.toUpperCase()} – ${next12.toUpperCase()}`,
          revenue: entry.revenue,
          orders: entry.orders
        });
      }
    } else {
      const dayBuckets = {};
      scopedOrders.forEach(o => {
        if (!o.createdAt) return;
        const d = new Date(o.createdAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (!dayBuckets[key]) {
          dayBuckets[key] = {
            key,
            shortLabel: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
            fullLabel: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
            revenue: 0,
            orders: 0
          };
        }
        dayBuckets[key].revenue += Number(o.totalAmount) || 0;
        dayBuckets[key].orders += 1;
      });
      trendBuckets = Object.values(dayBuckets)
        .sort((a, b) => a.key.localeCompare(b.key))
        .slice(-14);
    }

    const maxTrendRev = Math.max(...trendBuckets.map(b => b.revenue), 1);
    const peakBucket = trendBuckets.reduce(
      (best, curr) => (curr.revenue > (best?.revenue || 0) ? curr : best),
      null
    );

    return {
      isHourlyMode,
      topDishes,
      trendBuckets,
      maxTrendRev,
      peakBucket
    };
  }, [outlets, scopedOrders, dateRange]);

  const outletPerformanceList = useMemo(() => {
    return outlets
      .map(outlet => {
        const unitOrders = scopedOrders.filter(o => (o.restaurantId || PRIMARY_OUTLET.id) === outlet.id);
        let revenue = 0;
        let cashRevenue = 0;
        let upiRevenue = 0;
        let swiggyRevenue = 0;
        let zomatoRevenue = 0;
        let inKitchen = 0;
        const itemQtyMap = {};

        unitOrders.forEach(o => {
          const amt = Number(o.totalAmount) || 0;
          const ch = getOrderPaymentChannel(o);
          revenue += amt;
          if (ch === 'cash') cashRevenue += amt;
          else if (ch === 'upi') upiRevenue += amt;
          else if (ch === 'swiggy') swiggyRevenue += amt;
          else if (ch === 'zomato') zomatoRevenue += amt;
          if (o.status !== 'completed' && !o.dismissedFromKitchen && !isHDOrder(o)) {
            inKitchen += 1;
          }
          (o.items || []).forEach(it => {
            itemQtyMap[it.name] = (itemQtyMap[it.name] || 0) + (it.quantity || 1);
          });
        });

        const topDishEntry = Object.entries(itemQtyMap).sort((a, b) => b[1] - a[1])[0];

        return {
          outlet,
          revenue,
          ordersCount: unitOrders.length,
          cashRevenue,
          upiRevenue,
          swiggyRevenue,
          zomatoRevenue,
          inKitchen,
          topDish: topDishEntry ? `${topDishEntry[0]} (${topDishEntry[1]})` : 'No sales in period'
        };
      })
      .sort((a, b) => {
        if (b.revenue !== a.revenue) return b.revenue - a.revenue;
        return a.outlet.name.localeCompare(b.outlet.name);
      });
  }, [outlets, scopedOrders]);

  const handleDownloadCompanyCSV = () => {
    const headers = ['Outlet Name', 'Order Token', 'Type', 'Date & Time', 'Status', 'Payment Mode', 'Items', 'Amount (INR)'];
    const outletNameMap = {};
    outlets.forEach(o => { outletNameMap[o.id] = o.name; });

    const rows = scopedOrders.map(o => {
      const oName = outletNameMap[o.restaurantId] || o.restaurantId;
      const dt = o.createdAt ? new Date(o.createdAt).toLocaleString('en-IN') : 'N/A';
      const itemsStr = (o.items || []).map(i => `${i.quantity}x ${i.name}`).join('; ');
      return [
        `"${oName.replace(/"/g, '""')}"`,
        `#${o.id}`,
        o.orderType === 'hd' ? 'COC HD' : 'REGULAR',
        `"${dt}"`,
        `"${(o.status || 'new').toUpperCase()}"`,
        `"${getOrderPaymentLabel(o)}"`,
        `"${itemsStr.replace(/"/g, '""')}"`,
        o.totalAmount || 0
      ];
    });

    const summary = [
      `"${companyConfig.companyName.toUpperCase()} - ALL OUTLETS MASTER REPORT"`,
      `"Period:","${dateRange.toUpperCase()}"`,
      `"Total Outlets:",${outlets.length}`,
      `"Combined Orders:",${companyMetrics.totalOrders}`,
      `"Combined Revenue (INR):",${companyMetrics.totalRevenue}`,
      `"Combined Cash (INR):",${companyMetrics.cashRevenue}`,
      `"Combined Online UPI (INR):",${companyMetrics.upiRevenue}`,
      `""`,
      headers.join(',')
    ];

    const csv = summary.join('\n') + '\n' + rows.map(r => r.join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${companyConfig.companyName.replace(/\s+/g, '_')}_Master_Report_${dateRange}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openCreateOutletModal = () => {
    setEditingOutlet(null);
    setOutletName('');
    setOutletTagline('100% Pure Veg Kitchen');
    setOutletBranchName('');
    setOutletPhone('');
    setOutletAddress('');
    setOutletGstin('');
    setOutletPin('');
    setOutletTakeOrderPin(DEFAULT_TAKE_ORDER_PIN);
    setOutletDefaultView('pos');
    setOutletPermissions(getDefaultOutletPermissions('__new__', 'pos'));
    setOutletLogo('');
    setOutletIsActive(true);
    setStarterMenuSourceId('');
    setOutletFormError('');
    setIsOutletModalOpen(true);
  };

  const openEditOutletModal = (outlet) => {
    setEditingOutlet(outlet);
    setOutletName(outlet.name);
    setOutletTagline(outlet.tagline || '');
    setOutletBranchName(outlet.branchName || '');
    setOutletPhone(outlet.phone || '');
    setOutletAddress(outlet.address || '');
    setOutletGstin(outlet.gstin || '');
    const isNonCoc = Boolean(outlet.id && outlet.id !== 'court-diyanvi');
    const resolvedDefault = outlet.defaultView === 'pos' || isNonCoc ? 'pos' : 'customer';
    setOutletPin(outlet.staffPin || '');
    setOutletTakeOrderPin(outlet.takeOrderPin || DEFAULT_TAKE_ORDER_PIN);
    setOutletDefaultView(resolvedDefault);
    setOutletPermissions(normalizeOutletPermissions(outlet.permissions, outlet.id, resolvedDefault));
    setOutletLogo(outlet.logo || '');
    setOutletIsActive(outlet.isActive !== false);
    setStarterMenuSourceId('');
    setOutletFormError('');
    setIsOutletModalOpen(true);
  };

  const handleLogoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingLogo(true);
    setOutletFormError('');
    try {
      const compressed = await compressImageToDataUrl(file, 280, 0.82);
      setOutletLogo(compressed);
    } catch (err) {
      setOutletFormError(err?.message || 'Could not process uploaded logo.');
    } finally {
      setIsProcessingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleSaveOutlet = async (e) => {
    e.preventDefault();
    setOutletFormError('');
    if (!outletName.trim()) {
      setOutletFormError('Please enter an outlet name.');
      return;
    }
    const cleanPin = outletPin.replace(/\D/g, '');
    if (cleanPin.length < 4) {
      setOutletFormError('Cafe View PIN must be at least 4 digits.');
      return;
    }
    const cleanTakeOrderPin = outletTakeOrderPin.replace(/\D/g, '');
    if (cleanTakeOrderPin.length < 4) {
      setOutletFormError('Take Order PIN must be at least 4 digits.');
      return;
    }

    setIsSavingOutlet(true);
    try {
      if (editingOutlet) {
        await updateOutlet(editingOutlet.id, {
          name: outletName.trim(),
          tagline: outletTagline.trim() || 'Fresh Cafe & Kitchen',
          branchName: outletBranchName.trim(),
          phone: outletPhone.trim(),
          address: outletAddress.trim(),
          gstin: outletGstin.trim().toUpperCase(),
          staffPin: cleanPin,
          takeOrderPin: cleanTakeOrderPin,
          defaultView: outletDefaultView,
          permissions: normalizeOutletPermissions(outletPermissions, editingOutlet.id, outletDefaultView),
          logo: outletLogo,
          logoWhite: outletLogo,
          isActive: outletIsActive
        });
        showToast(`Updated outlet "${outletName.trim()}"`);
      } else {
        const created = await createOutlet({
          name: outletName.trim(),
          tagline: outletTagline.trim() || 'Fresh Cafe & Kitchen',
          branchName: outletBranchName.trim(),
          phone: outletPhone.trim(),
          address: outletAddress.trim(),
          gstin: outletGstin.trim().toUpperCase(),
          staffPin: cleanPin,
          takeOrderPin: cleanTakeOrderPin,
          defaultView: outletDefaultView,
          permissions: normalizeOutletPermissions(outletPermissions, '__new__', outletDefaultView),
          logo: outletLogo
        });
        if (starterMenuSourceId) {
          await copyMenuToOutlet(starterMenuSourceId, created.id);
        }
        showToast(`Created new outlet "${created.name}"`);
      }
      setIsOutletModalOpen(false);
    } catch (err) {
      setOutletFormError(err?.message || 'Could not save outlet.');
    } finally {
      setIsSavingOutlet(false);
    }
  };

  const handleDeleteOutlet = async (outlet) => {
    if (outlet.isPrimary) return;
    if (!window.confirm(`Delete outlet "${outlet.name}"? Past order history remains archived, and its QR link will stop accepting new orders.`)) {
      return;
    }
    try {
      await deleteOutlet(outlet.id);
      setIsOutletModalOpen(false);
      showToast(`Deleted outlet "${outlet.name}"`);
    } catch (err) {
      setOutletFormError(err?.message || 'Could not delete outlet.');
    }
  };

  const handleCopyOutletLink = async (outletId) => {
    if (typeof window === 'undefined') return;
    const host = window.location.hostname.toLowerCase();
    const publicOrigin = (host === '127.0.0.1' || host === 'localhost')
      ? 'https://myfoodcart-hub.vercel.app'
      : window.location.origin;
    const isHubHost = host.startsWith('myfoodcart-') || host.startsWith('hoas-') || window.location.pathname.startsWith('/master') || window.location.pathname.startsWith('/u/');
    const shareUrl = isHubHost
      ? `${publicOrigin}/u/${encodeURIComponent(outletId)}/`
      : `${publicOrigin}/?outlet=${encodeURIComponent(outletId)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedOutletId(outletId);
      setTimeout(() => setCopiedOutletId(null), 2000);
    } catch {
      window.prompt('Copy Outlet Menu Link:', shareUrl);
    }
  };

  const openSettingsModal = () => {
    setSettingsCompanyName(companyConfig.companyName);
    setSettingsCompanyLogo(companyConfig.companyLogo || '/myfoodcart-square.jpg');
    setCurrentMasterInput('');
    setNewMasterPassword('');
    setSettingsError('');
    setIsSettingsOpen(true);
  };

  const handleCompanyLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSettingsError('');
    setIsProcessingCompanyLogo(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 320, 0.85);
      setSettingsCompanyLogo(dataUrl);
    } catch (err) {
      setSettingsError(err?.message || 'Could not process company logo.');
    } finally {
      setIsProcessingCompanyLogo(false);
      e.target.value = '';
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSettingsError('');
    if (!settingsCompanyName.trim()) {
      setSettingsError('Please enter a Company Name.');
      return;
    }

    let nextPassword = companyConfig.masterPassword;
    if (newMasterPassword.trim()) {
      if (currentMasterInput !== companyConfig.masterPassword) {
        setSettingsError('Current Master Password does not match.');
        return;
      }
      if (newMasterPassword.trim().length < 6) {
        setSettingsError('New Master Password must be at least 6 characters.');
        return;
      }
      nextPassword = newMasterPassword.trim();
    }

    setIsSavingSettings(true);
    try {
      await updateCompanyConfig({
        companyName: settingsCompanyName.trim(),
        masterPassword: nextPassword,
        companyLogo: settingsCompanyLogo || '/myfoodcart-square.jpg'
      });
      setIsSettingsOpen(false);
      showToast(`Updated Master Settings (${settingsCompanyName.trim()})`);
    } catch (err) {
      setSettingsError(err?.message || 'Failed to save company settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  return (
    <div className="cafe-portal-container reports-container">
      {/* Dark Company Master Bar */}
      <header className="cafe-management-bar master-flow-bar no-print">
        <div className="cafe-admin-brand">
          <div className="master-company-emblem">
            <img
              src={companyConfig.companyLogo || '/myfoodcart-square.jpg'}
              alt={companyConfig.companyName}
              className="master-company-logo-img"
            />
          </div>
          <div>
            <h2>{companyConfig.companyName.toUpperCase()} • MASTER FLOW</h2>
            <p>All Outlets Command & Performance Hub</p>
          </div>
        </div>

        <div className="cafe-admin-actions master-header-actions">
          {canShowInstall && (
            <button
              type="button"
              className="btn-admin-nav"
              onClick={async () => {
                const res = await triggerInstall();
                if (res?.message) showToast(res.message);
              }}
              id="master-install-app-btn"
              title="Install Myfoodcart Mobile App"
            >
              <Download size={14} />
              <span>Install App</span>
            </button>
          )}
          <button
            type="button"
            className="btn-admin-nav primary"
            onClick={openCreateOutletModal}
            id="master-create-outlet-btn"
          >
            <Plus size={14} />
            <span>Add Outlet</span>
          </button>

          <button
            type="button"
            className="btn-admin-nav"
            onClick={openSettingsModal}
            id="master-settings-btn"
            title="Edit Company Name & Master Password"
          >
            <Settings size={14} />
            <span>Settings</span>
          </button>

          <button
            type="button"
            className="btn-admin-nav lock-btn"
            onClick={onLockMaster}
            id="master-lock-btn"
          >
            <Lock size={13} />
            <span>Lock</span>
          </button>
        </div>

        {/* Mobile App 3-Line Master Menu Trigger */}
        <button
          type="button"
          className="mobile-menu-toggle-btn"
          onClick={() => setIsMobileMasterMenuOpen(true)}
          aria-label="Open Master Menu"
          id="master-mobile-menu-btn"
        >
          <Menu size={20} />
        </button>
      </header>

      <div className="reports-page-wrapper master-flow-page">
        {toastMsg && (
          <div className="receipt-status-banner success" style={{ margin: 0 }}>
            <CheckCircle2 size={15} />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Toolbar & Export Row */}
        <div className="reports-toolbar-card">
          <div className="master-overview-heading">
            {companyConfig.companyName === 'Myfoodcart' ? (
              <div className="master-overview-brand-row">
                <img
                  src="/myfoodcart-wordmark.jpg"
                  alt="Myfoodcart"
                  className="master-overview-wordmark"
                />
                <span className="master-overview-pill">Performance Overview</span>
              </div>
            ) : (
              <h2 className="reports-headline">{companyConfig.companyName} Performance Overview</h2>
            )}
            <p className="reports-subhead">
              {outlets.length} Total Outlets • Live Combined Revenue, Cash vs Online & Unit Analytics
            </p>
          </div>

          <div className="reports-toolbar-actions master-toolbar-actions">
            <button
              type="button"
              onClick={() => setIncludeHdInTotals(prev => !prev)}
              className={`reports-action-btn ${includeHdInTotals ? 'hd-active' : 'hd-toggle'}`}
              title="Include Court of Cravings COC HD orders in company totals"
              id="master-toggle-hd-btn"
            >
              <Building2 size={13} />
              <span>{includeHdInTotals ? 'With COC HD' : 'Regular Only'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCompanyCSV}
              disabled={scopedOrders.length === 0}
              className="reports-action-btn secondary"
              id="master-export-csv-btn"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handleRefreshAll}
              className="reports-action-btn secondary"
              id="master-refresh-btn"
            >
              <RefreshCw size={13} className={isRefreshing ? 'spin-icon' : ''} />
              <span>{isRefreshing ? 'Syncing…' : 'Sync All'}</span>
            </button>
          </div>
        </div>

        {/* Date Period Filter Bar */}
        <div className="reports-filters-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--color-espresso)', fontSize: '0.82rem', fontWeight: '800' }}>
            <Calendar size={15} color="var(--color-gold)" />
            <span>Period:</span>
          </div>

          <div className="reports-pill-group master-period-pills">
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
                type="button"
                onClick={() => setDateRange(pill.id)}
                className={`reports-period-pill ${dateRange === pill.id ? 'active' : ''}`}
                id={`master-period-${pill.id}`}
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
                />
              </div>
              <div className="reports-custom-date-field">
                <span>To:</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="reports-date-input"
                />
              </div>
              {(customFrom || customTo) && (
                <button
                  type="button"
                  onClick={() => { setCustomFrom(''); setCustomTo(''); }}
                  className="reports-custom-clear-btn"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* All-Company Combined KPI Cards */}
        <div className="reports-kpi-grid">
          <div className="kpi-card revenue-card">
            <div className="kpi-top">
              <span className="kpi-label">COMBINED REVENUE</span>
              <span className="kpi-icon-pill gold">₹</span>
            </div>
            <div className="kpi-value">₹{companyMetrics.totalRevenue.toLocaleString('en-IN')}</div>
            <div className="kpi-sub master-kpi-sub-row">
              <span>Avg ₹{companyMetrics.avgOrderValue.toLocaleString('en-IN')}/order</span>
              {companyMetrics.revDeltaPct !== null && (
                <span className={`master-delta-pill ${companyMetrics.revDeltaPct > 0 ? 'up' : companyMetrics.revDeltaPct < 0 ? 'down' : 'flat'}`}>
                  {companyMetrics.revDeltaPct > 0 ? <ArrowUpRight size={11} /> : companyMetrics.revDeltaPct < 0 ? <ArrowDownRight size={11} /> : null}
                  {companyMetrics.revDeltaPct > 0 ? `+${companyMetrics.revDeltaPct}%` : `${companyMetrics.revDeltaPct}%`} {companyMetrics.compareLabel}
                </span>
              )}
            </div>
          </div>

          <div className="kpi-card orders-card">
            <div className="kpi-top">
              <span className="kpi-label">TOTAL ORDERS</span>
              <TrendingUp size={16} color="#926E38" />
            </div>
            <div className="kpi-value">{companyMetrics.totalOrders}</div>
            <div className="kpi-sub master-kpi-sub-row">
              <span>
                <strong style={{ color: '#57534E' }}>{companyMetrics.completedCount} Done</strong>
                {companyMetrics.inKitchenCount > 0 && ` • ${companyMetrics.inKitchenCount} Live`}
              </span>
              {companyMetrics.ordersDeltaPct !== null && (
                <span className={`master-delta-pill ${companyMetrics.ordersDeltaPct > 0 ? 'up' : companyMetrics.ordersDeltaPct < 0 ? 'down' : 'flat'}`}>
                  {companyMetrics.ordersDeltaPct > 0 ? `+${companyMetrics.ordersDeltaPct}%` : `${companyMetrics.ordersDeltaPct}%`} {companyMetrics.compareLabel}
                </span>
              )}
            </div>
          </div>

          <div className="kpi-card aov-card">
            <div className="kpi-top">
              <span className="kpi-label">CASH COLLECTED</span>
              <Banknote size={16} color="var(--mf-cash)" />
            </div>
            <div className="kpi-value" style={{ color: 'var(--mf-cash)' }}>
              ₹{companyMetrics.cashRevenue.toLocaleString('en-IN')}
            </div>
            <div className="kpi-sub">
              {companyMetrics.cashCount} orders ({companyMetrics.cashSharePct}%)
              {companyMetrics.unmarkedCount > 0 && (
                <span style={{ color: '#B45309', fontWeight: '700' }}>
                  {' '}• {companyMetrics.unmarkedCount} unmarked
                </span>
              )}
            </div>
          </div>

          <div className="kpi-card status-card">
            <div className="kpi-top">
              <span className="kpi-label">ONLINE • SWIGGY • ZOMATO</span>
              <Smartphone size={16} color="var(--mf-online)" />
            </div>
            <div className="kpi-value" style={{ color: 'var(--mf-online)' }}>
              ₹{companyMetrics.digitalRevenue.toLocaleString('en-IN')}
            </div>
            <div className="kpi-sub">
              UPI ₹{companyMetrics.upiRevenue.toLocaleString('en-IN')}
              {companyMetrics.swiggyCount > 0 ? ` • Swiggy ₹${companyMetrics.swiggyRevenue.toLocaleString('en-IN')}` : ''}
              {companyMetrics.zomatoCount > 0 ? ` • Zomato ₹${companyMetrics.zomatoRevenue.toLocaleString('en-IN')}` : ''}
            </div>
          </div>
        </div>

        {/* Payment Split & Channel Split Banners Side-by-Side */}
        <div className="master-dual-split-grid">
          <div className="master-split-banner">
            <div className="master-split-labels">
              <span style={{ color: 'var(--mf-cash)' }}>
                Cash Share: {companyMetrics.cashSharePct}% (₹{companyMetrics.cashRevenue.toLocaleString('en-IN')})
              </span>
              <span style={{ color: 'var(--mf-online)' }}>
                Online / Delivery: {companyMetrics.upiSharePct}% (₹{companyMetrics.digitalRevenue.toLocaleString('en-IN')})
              </span>
            </div>
            <div className="master-split-track">
              <div className="master-split-cash" style={{ width: `${companyMetrics.cashSharePct}%` }} />
              <div className="master-split-upi" style={{ width: `${companyMetrics.upiSharePct}%` }} />
            </div>
          </div>

          <div className="master-split-banner">
            <div className="master-split-labels">
              <span style={{ color: 'var(--mf-qr)' }}>
                QR Menu: {companyMetrics.qrSharePct}% ({companyMetrics.qrOrdersCount} • ₹{companyMetrics.qrRevenue.toLocaleString('en-IN')})
              </span>
              <span style={{ color: 'var(--mf-pos)' }}>
                Counter POS: {companyMetrics.posSharePct}% ({companyMetrics.posOrdersCount} • ₹{companyMetrics.posRevenue.toLocaleString('en-IN')})
              </span>
            </div>
            <div className="master-split-track">
              <div className="master-split-qr" style={{ width: `${companyMetrics.qrSharePct}%` }} />
              <div className="master-split-pos" style={{ width: `${companyMetrics.posSharePct}%` }} />
            </div>
          </div>
        </div>

        {/* All Outlets Unit-by-Unit Comparison */}
        <div className="master-outlets-section">
          <div className="master-section-head">
            <div>
              <h3>All Outlets Performance ({outletPerformanceList.length})</h3>
              <p>Ranked by revenue • Manage any unit's POS, Kitchen, Reports, Statement, Menu or QR</p>
            </div>
          </div>

          <div className="master-outlets-grid">
            {outletPerformanceList.map((entry, idx) => {
              const { outlet, revenue, ordersCount, cashRevenue, upiRevenue, swiggyRevenue, zomatoRevenue, inKitchen, topDish } = entry;
              const onlineAndAgg = upiRevenue + swiggyRevenue + zomatoRevenue;
              const revPct = companyMetrics.totalRevenue > 0
                ? Math.round((revenue / companyMetrics.totalRevenue) * 100)
                : 0;
              const payTotal = cashRevenue + onlineAndAgg;
              const cashPct = payTotal > 0 ? Math.round((cashRevenue / payTotal) * 100) : 0;
              const upiPct = payTotal > 0 ? 100 - cashPct : 0;
              const isExpanded = expandedOutletId === outlet.id;

              return (
                <div
                  key={outlet.id}
                  className={`master-outlet-card ${outlet.isActive === false ? 'paused' : ''} ${isExpanded ? 'expanded' : 'collapsed'}`}
                >
                  <button
                    type="button"
                    className="master-outlet-toggle-header"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedOutletId(prev => (prev === outlet.id ? null : outlet.id))}
                  >
                    <div className="master-outlet-top">
                      <div className="master-outlet-identity">
                        <span className="master-rank-badge">#{idx + 1}</span>
                        {outlet.logo ? (
                          <img src={outlet.logo} alt={outlet.name} className="master-outlet-logo" />
                        ) : (
                          <div className="outlet-monogram-badge">
                            {outlet.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <h4 className="master-outlet-name">{outlet.name}</h4>
                            {outlet.hasCocHd && <span className="mm-tag custom">COC HD</span>}
                            {outlet.isActive === false && <span className="mm-tag oos">PAUSED</span>}
                          </div>
                        </div>
                      </div>

                      <div className="master-outlet-rev-box">
                        <strong>₹{revenue.toLocaleString('en-IN')}</strong>
                        <span>{revPct}% share</span>
                      </div>
                    </div>

                    {/* Per-Outlet Cash vs Online Bar (Visible Before Dropdown) */}
                    <div className="master-outlet-pay-bar-wrap">
                      <div className="master-outlet-pay-labels">
                        <span style={{ color: 'var(--mf-cash)' }}>Cash {cashPct}%</span>
                        <span style={{ color: 'var(--mf-online)' }}>Online {upiPct}%</span>
                      </div>
                      <div className="master-split-track compact">
                        <div className="master-split-cash" style={{ width: `${cashPct}%` }} />
                        <div className="master-split-upi" style={{ width: `${upiPct}%` }} />
                      </div>
                    </div>

                    <div className="master-outlet-quick-row">
                      <div className="master-outlet-quick-metrics">
                        <span><strong>{ordersCount}</strong> {ordersCount === 1 ? 'Order' : 'Orders'}</span>
                        <span className="master-quick-sep">•</span>
                        <span>Cash <strong style={{ color: 'var(--mf-cash)' }}>₹{cashRevenue.toLocaleString('en-IN')}</strong></span>
                        <span className="master-quick-sep">•</span>
                        <span>Online <strong style={{ color: 'var(--mf-online)' }}>₹{upiRevenue.toLocaleString('en-IN')}</strong></span>
                        {swiggyRevenue > 0 && (
                          <>
                            <span className="master-quick-sep">•</span>
                            <span>Swiggy <strong style={{ color: '#EA580C' }}>₹{swiggyRevenue.toLocaleString('en-IN')}</strong></span>
                          </>
                        )}
                        {zomatoRevenue > 0 && (
                          <>
                            <span className="master-quick-sep">•</span>
                            <span>Zomato <strong style={{ color: '#DC2626' }}>₹{zomatoRevenue.toLocaleString('en-IN')}</strong></span>
                          </>
                        )}
                        {inKitchen > 0 && (
                          <>
                            <span className="master-quick-sep">•</span>
                            <span>Kitchen <strong style={{ color: '#D97706' }}>{inKitchen}</strong></span>
                          </>
                        )}
                      </div>
                      <span className="master-outlet-chevron-pill">
                        {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="master-outlet-dropdown-body">
                      {/* Tagline & Staff PIN Bar */}
                      <div className="master-outlet-meta-bar">
                        <span>{outlet.tagline || 'Fresh Kitchen'}</span>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <span className="master-outlet-pin-chip">Admin PIN: {outlet.staffPin}</span>
                          <span className="master-outlet-pin-chip">Cashier PIN: {outlet.takeOrderPin || DEFAULT_TAKE_ORDER_PIN}</span>
                        </div>
                      </div>

                      {/* Visual Revenue Share Bar */}
                      <div className="master-share-track">
                        <div className="master-share-fill" style={{ width: `${Math.max(revPct, revenue > 0 ? 4 : 0)}%` }} />
                      </div>

                      <div className="master-outlet-topdish">
                        <span>Top Seller:</span> <strong>{topDish}</strong>
                      </div>

                      {/* Balanced Quick Unit Actions */}
                      <div className="master-outlet-actions">
                        <button
                          type="button"
                          onClick={() => onOpenOutletView(outlet.id, 'pos')}
                          className="master-unit-btn primary"
                        >
                          <ShoppingBag size={12} />
                          <span>POS</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenOutletView(outlet.id, 'kitchen')}
                          className="master-unit-btn"
                        >
                          <ChefHat size={12} />
                          <span>Kitchen</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenOutletView(outlet.id, 'reports')}
                          className="master-unit-btn"
                        >
                          <BarChart3 size={12} />
                          <span>Reports</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenOutletView(outlet.id, 'statement')}
                          className="master-unit-btn"
                        >
                          <FileText size={12} />
                          <span>Statement</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenOutletView(outlet.id, 'menu-manager')}
                          className="master-unit-btn"
                        >
                          <UtensilsCrossed size={12} />
                          <span>Menu</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenOutletView(outlet.id, 'qr')}
                          className="master-unit-btn"
                        >
                          <QrCode size={12} />
                          <span>QR Stand</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyOutletLink(outlet.id)}
                          className="master-unit-btn"
                          title="Copy Customer QR Menu Link"
                        >
                          {copiedOutletId === outlet.id ? <Check size={12} color="#15803D" /> : <Copy size={12} />}
                          <span>{copiedOutletId === outlet.id ? 'Copied' : 'Link'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditOutletModal(outlet)}
                          className="master-unit-btn"
                          title="Edit Outlet Name, Logo or Staff PIN"
                        >
                          <Pencil size={12} />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Add New Outlet Action Slot Card */}
            <button
              type="button"
              onClick={openCreateOutletModal}
              className="master-add-slot-card"
              id="master-add-slot-card-btn"
            >
              <span className="master-add-slot-icon">
                <Plus size={20} />
              </span>
              <div className="master-add-slot-copy">
                <strong>Add Another Outlet</strong>
                <span>Set custom name, logo, Staff PIN &amp; independent menu for unit #{outletPerformanceList.length + 1}.</span>
              </div>
            </button>
          </div>
        </div>

        {/* Visual Analytics & Insights Section (#1 Comparison, #2 Rush/Trend, #4 Top Dishes) */}
        <div className="master-outlets-section master-analytics-section">
          <div className="master-section-head">
            <div>
              <h3>Company Analytics &amp; Trends</h3>
              <p>Outlet revenue chart, hourly/daily rush &amp; top-selling dishes across all units</p>
            </div>
            <button
              type="button"
              className="reports-action-btn secondary"
              onClick={() => setShowAnalyticsPanel(prev => !prev)}
              id="master-toggle-analytics-btn"
            >
              {showAnalyticsPanel ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>{showAnalyticsPanel ? 'Hide Charts' : 'Show Charts'}</span>
            </button>
          </div>

          {showAnalyticsPanel && (
            <div className="master-analytics-grid">
              {/* 1. Outlet Revenue Comparison Bar Chart */}
              <div className="master-analytics-card">
                <div className="master-analytics-card-head">
                  <div className="master-analytics-title">
                    <BarChart3 size={15} color="#926E38" />
                    <h4>Outlet Comparison</h4>
                  </div>
                  <div className="master-legend-dots">
                    <span><i style={{ background: 'var(--mf-cash)' }} />Cash</span>
                    <span><i style={{ background: 'var(--mf-online)' }} />Online</span>
                    {companyMetrics.unmarkedCount > 0 && (
                      <span><i style={{ background: '#D97706' }} />Unmarked</span>
                    )}
                  </div>
                </div>

                {(() => {
                  const maxRev = Math.max(...outletPerformanceList.map(e => e.revenue), 1);
                  return (
                    <div className="master-bar-compare-list">
                      {outletPerformanceList.map((entry, idx) => {
                        const { outlet, revenue, cashRevenue, upiRevenue } = entry;
                        const unmarkedRev = Math.max(0, revenue - cashRevenue - upiRevenue);
                        const cashW = (cashRevenue / maxRev) * 100;
                        const upiW = (upiRevenue / maxRev) * 100;
                        const unmW = (unmarkedRev / maxRev) * 100;
                        return (
                          <div key={outlet.id} className="master-bar-row">
                            <div className="master-bar-row-meta">
                              <span className="master-bar-name">
                                <strong>#{idx + 1}</strong> {outlet.name}
                              </span>
                              <strong className="master-bar-val">₹{revenue.toLocaleString('en-IN')}</strong>
                            </div>
                            <div className="master-bar-track">
                              {cashW > 0 && (
                                <div
                                  className="master-bar-seg cash"
                                  style={{ width: `${Math.max(cashW, 2)}%` }}
                                  title={`Cash: ₹${cashRevenue.toLocaleString('en-IN')}`}
                                />
                              )}
                              {upiW > 0 && (
                                <div
                                  className="master-bar-seg upi"
                                  style={{ width: `${Math.max(upiW, 2)}%` }}
                                  title={`Online: ₹${upiRevenue.toLocaleString('en-IN')}`}
                                />
                              )}
                              {unmW > 0 && (
                                <div
                                  className="master-bar-seg unmarked"
                                  style={{ width: `${Math.max(unmW, 2)}%` }}
                                  title={`Unmarked: ₹${unmarkedRev.toLocaleString('en-IN')}`}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* 2. Hourly Rush or Daily Revenue Trend */}
              <div className="master-analytics-card">
                <div className="master-analytics-card-head">
                  <div className="master-analytics-title">
                    <Clock size={15} color="#926E38" />
                    <h4>{masterAnalytics.isHourlyMode ? 'Hourly Rush' : 'Daily Revenue Trend'}</h4>
                  </div>
                  {masterAnalytics.peakBucket && masterAnalytics.peakBucket.revenue > 0 && (
                    <span className="master-peak-pill">
                      Peak: {masterAnalytics.peakBucket.shortLabel}
                    </span>
                  )}
                </div>

                {masterAnalytics.trendBuckets.length === 0 || companyMetrics.totalOrders === 0 ? (
                  <div className="master-analytics-empty">
                    No orders recorded in this period yet.
                  </div>
                ) : (
                  <>
                    <div className="master-trend-caption">
                      {activeTrendIdx !== null && masterAnalytics.trendBuckets[activeTrendIdx]
                        ? `${masterAnalytics.trendBuckets[activeTrendIdx].fullLabel}: ₹${masterAnalytics.trendBuckets[activeTrendIdx].revenue.toLocaleString('en-IN')} (${masterAnalytics.trendBuckets[activeTrendIdx].orders} orders)`
                        : masterAnalytics.peakBucket && masterAnalytics.peakBucket.revenue > 0
                          ? `Busiest: ${masterAnalytics.peakBucket.fullLabel} • ₹${masterAnalytics.peakBucket.revenue.toLocaleString('en-IN')} (${masterAnalytics.peakBucket.orders} orders)`
                          : 'Tap or hover any bar for breakdown'}
                    </div>
                    <div className="master-trend-chart">
                      {masterAnalytics.trendBuckets.map((bucket, idx) => {
                        const heightPct = bucket.revenue > 0
                          ? Math.max(10, Math.round((bucket.revenue / masterAnalytics.maxTrendRev) * 100))
                          : 4;
                        const isPeak = masterAnalytics.peakBucket?.key === bucket.key && bucket.revenue > 0;
                        const isSelected = activeTrendIdx === idx;
                        return (
                          <button
                            key={bucket.key}
                            type="button"
                            className={`master-trend-col ${isPeak ? 'peak' : ''} ${isSelected ? 'selected' : ''}`}
                            onMouseEnter={() => setActiveTrendIdx(idx)}
                            onMouseLeave={() => setActiveTrendIdx(null)}
                            onClick={() => setActiveTrendIdx(prev => (prev === idx ? null : idx))}
                            title={`${bucket.fullLabel}: ₹${bucket.revenue.toLocaleString('en-IN')} (${bucket.orders} orders)`}
                          >
                            <div className="master-trend-bar-wrap">
                              <div
                                className="master-trend-bar"
                                style={{ height: `${heightPct}%`, opacity: bucket.revenue > 0 ? 1 : 0.25 }}
                              />
                            </div>
                            <span className="master-trend-label">{bucket.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* 4. Top-Selling Dishes Across All Outlets + AOV */}
              <div className="master-analytics-card">
                <div className="master-analytics-card-head">
                  <div className="master-analytics-title">
                    <Award size={15} color="#926E38" />
                    <h4>Top Selling Dishes</h4>
                  </div>
                  <span className="master-peak-pill">
                    AOV: ₹{companyMetrics.avgOrderValue.toLocaleString('en-IN')}
                  </span>
                </div>

                {masterAnalytics.topDishes.length === 0 ? (
                  <div className="master-analytics-empty">
                    Best-selling items across outlets will appear here once orders arrive.
                  </div>
                ) : (
                  <div className="master-top-dishes-list">
                    {masterAnalytics.topDishes.map((dish, idx) => (
                      <div key={dish.key} className="master-top-dish-row">
                        <div className="master-top-dish-left">
                          <span className="master-rank-badge">#{idx + 1}</span>
                          <div style={{ minWidth: 0 }}>
                            <div className="master-top-dish-name">{dish.name}</div>
                            <div className="master-top-dish-outlet">{dish.outletName} • {dish.qty} sold</div>
                          </div>
                        </div>
                        <strong className="master-top-dish-rev">₹{dish.revenue.toLocaleString('en-IN')}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Outlet Modal */}
      {isOutletModalOpen && (
        <div
          className="receipt-modal-backdrop"
          onClick={() => !isSavingOutlet && setIsOutletModalOpen(false)}
          id="master-outlet-modal-backdrop"
        >
          <form
            className="receipt-modal-card mm-form-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveOutlet}
          >
            <div className="receipt-modal-head">
              <button
                type="button"
                onClick={() => setIsOutletModalOpen(false)}
                disabled={isSavingOutlet}
                className="receipt-close-btn"
              >
                <X size={16} />
              </button>
              <h2 className="receipt-cafe-title">
                {editingOutlet ? 'EDIT OUTLET' : 'CREATE NEW OUTLET'}
              </h2>
              <p className="receipt-cafe-meta">
                {companyConfig.companyName} • Independent Menu, Pricing & Staff PIN
              </p>
            </div>

            <div className="mm-modal-body">
              {outletFormError && (
                <div className="receipt-status-banner error" style={{ margin: 0 }}>
                  <span>{outletFormError}</span>
                </div>
              )}

              {/* Outlet Logo Upload */}
              <div className="mm-photo-upload-row">
                {outletLogo ? (
                  <img src={outletLogo} alt="Outlet Logo" className="mm-photo-preview" />
                ) : (
                  <div className="outlet-monogram-badge large">
                    {(outletName || 'OT').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="mm-photo-upload-controls">
                  <span className="mm-field-label">Outlet Logo (Optional)</span>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.3rem' }}>
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      disabled={isProcessingLogo}
                      className="reports-action-btn bluetooth"
                    >
                      {isProcessingLogo ? <Loader2 size={13} className="spin-slow" /> : <Upload size={13} />}
                      <span>{isProcessingLogo ? 'Processing...' : 'Upload Logo'}</span>
                    </button>
                    {outletLogo && (
                      <button
                        type="button"
                        onClick={() => setOutletLogo('')}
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
                    onChange={handleLogoFileChange}
                    style={{ display: 'none' }}
                  />
                </div>
              </div>

              <div className="mm-field">
                <label className="mm-field-label" htmlFor="master-outlet-name-input">Outlet Name *</label>
                <input
                  id="master-outlet-name-input"
                  type="text"
                  className="mm-input"
                  placeholder="e.g. Spice Garden Kitchen"
                  value={outletName}
                  onChange={(e) => setOutletName(e.target.value)}
                  required
                />
              </div>

              <div className="mm-form-grid-two">
                <div className="mm-field">
                  <label className="mm-field-label" htmlFor="master-outlet-pin-input">Admin PIN *</label>
                  <input
                    id="master-outlet-pin-input"
                    type="text"
                    inputMode="numeric"
                    className="mm-input"
                    placeholder="Admin All Access (e.g. 7022)"
                    value={outletPin}
                    onChange={(e) => setOutletPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    required
                  />
                </div>

                <div className="mm-field">
                  <label className="mm-field-label" htmlFor="master-outlet-takeorder-pin-input">Cashier PIN *</label>
                  <input
                    id="master-outlet-takeorder-pin-input"
                    type="text"
                    inputMode="numeric"
                    className="mm-input"
                    placeholder="Cashier Access (e.g. 570022)"
                    value={outletTakeOrderPin}
                    onChange={(e) => setOutletTakeOrderPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    required
                  />
                </div>
              </div>

              <div className="master-permissions-box" id="master-outlet-permissions-box">
                <div className="master-permissions-head">
                  <div>
                    <span className="mm-field-label" style={{ display: 'block' }}>Company Role Permissions</span>
                    <span className="master-permissions-sub">
                      Control what Cashier PIN vs Admin PIN can open for this outlet
                    </span>
                  </div>
                  <select
                    id="master-outlet-default-view-select"
                    className="mm-input master-default-view-select"
                    value={outletDefaultView}
                    onChange={(e) => {
                      const nextView = e.target.value === 'pos' ? 'pos' : 'customer';
                      setOutletDefaultView(nextView);
                      if (!editingOutlet) {
                        setOutletPermissions(getDefaultOutletPermissions('__new__', nextView));
                      }
                    }}
                    aria-label="Default Opening Screen"
                  >
                    <option value="pos">Default: Counter POS (No QR)</option>
                    <option value="customer">Default: Customer QR Menu</option>
                  </select>
                </div>

                <div className="master-permissions-presets">
                  <button
                    type="button"
                    className="master-perm-preset-btn"
                    onClick={() => {
                      setOutletDefaultView('pos');
                      setOutletPermissions(
                        getDefaultOutletPermissions(editingOutlet?.id || '__new__', 'pos')
                      );
                    }}
                  >
                    Preset: Cashier (POS + Kitchen) / Admin (All)
                  </button>
                  <button
                    type="button"
                    className="master-perm-preset-btn"
                    onClick={() =>
                      setOutletPermissions((prev) => ({
                        ...prev,
                        admin: {
                          pos: true,
                          delivery: editingOutlet?.id !== 'court-diyanvi',
                          kitchen: true,
                          desk: true,
                          reports: true,
                          statement: true,
                          'menu-manager': true,
                          qr: true,
                          profile: true
                        }
                      }))
                    }
                  >
                    Admin: Allow All
                  </button>
                </div>

                <div className="master-permissions-table">
                  <div className="master-perm-row master-perm-header-row">
                    <span>Screen / Module</span>
                    <span>Cashier PIN</span>
                    <span>Admin PIN</span>
                  </div>
                  {OUTLET_PERMISSION_VIEWS.map(({ key, label, description }) => (
                    <div key={key} className="master-perm-row">
                      <div className="master-perm-label-col">
                        <strong>{label}</strong>
                        <span>{description}</span>
                      </div>
                      <label className="master-perm-check-cell">
                        <input
                          type="checkbox"
                          checked={Boolean(outletPermissions?.cashier?.[key])}
                          onChange={(e) =>
                            setOutletPermissions((prev) => ({
                              ...prev,
                              cashier: {
                                ...prev.cashier,
                                [key]: e.target.checked
                              }
                            }))
                          }
                        />
                      </label>
                      <label className="master-perm-check-cell">
                        <input
                          type="checkbox"
                          checked={outletPermissions?.admin?.[key] !== false}
                          onChange={(e) =>
                            setOutletPermissions((prev) => ({
                              ...prev,
                              admin: {
                                ...prev.admin,
                                [key]: e.target.checked
                              }
                            }))
                          }
                        />
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mm-form-grid-two">
                <div className="mm-field">
                  <label className="mm-field-label" htmlFor="master-outlet-tagline-input">Tagline / Subtitle</label>
                  <input
                    id="master-outlet-tagline-input"
                    type="text"
                    className="mm-input"
                    placeholder="e.g. 100% Pure Veg Kitchen"
                    value={outletTagline}
                    onChange={(e) => setOutletTagline(e.target.value)}
                  />
                </div>

                <div className="mm-field">
                  <label className="mm-field-label" htmlFor="master-outlet-branch-input">Branch / Area (Optional)</label>
                  <input
                    id="master-outlet-branch-input"
                    type="text"
                    className="mm-input"
                    placeholder="e.g. Indiranagar"
                    value={outletBranchName}
                    onChange={(e) => setOutletBranchName(e.target.value)}
                  />
                </div>
              </div>

              <div className="mm-form-grid-two">
                <div className="mm-field">
                  <label className="mm-field-label" htmlFor="master-outlet-phone-input">Phone (Optional)</label>
                  <input
                    id="master-outlet-phone-input"
                    type="tel"
                    className="mm-input"
                    placeholder="e.g. +91 98765 43210"
                    value={outletPhone}
                    onChange={(e) => setOutletPhone(e.target.value)}
                  />
                </div>

                <div className="mm-field">
                  <label className="mm-field-label" htmlFor="master-outlet-gstin-input">GSTIN (Optional)</label>
                  <input
                    id="master-outlet-gstin-input"
                    type="text"
                    className="mm-input"
                    placeholder="e.g. 29ABCDE1234F1Z5"
                    value={outletGstin}
                    onChange={(e) => setOutletGstin(e.target.value.toUpperCase())}
                  />
                </div>
              </div>

              <div className="mm-field">
                <label className="mm-field-label" htmlFor="master-outlet-address-input">Address (Optional)</label>
                <input
                  id="master-outlet-address-input"
                  type="text"
                  className="mm-input"
                  placeholder="Shown on customer bills & profile"
                  value={outletAddress}
                  onChange={(e) => setOutletAddress(e.target.value)}
                />
              </div>

              {!editingOutlet && (
                <div className="mm-field">
                  <label className="mm-field-label" htmlFor="master-starter-menu-select">Starter Menu</label>
                  <select
                    id="master-starter-menu-select"
                    className="mm-input"
                    value={starterMenuSourceId}
                    onChange={(e) => setStarterMenuSourceId(e.target.value)}
                  >
                    <option value="">Start with Blank Menu (Add dishes via Menu Manager)</option>
                    {outlets.map(o => (
                      <option key={o.id} value={o.id}>
                        Copy dishes & categories from: {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editingOutlet && (
                <label className="mm-stock-checkbox-row">
                  <input
                    type="checkbox"
                    checked={outletIsActive}
                    onChange={(e) => setOutletIsActive(e.target.checked)}
                  />
                  <span>Outlet is Active (accepting customer QR & POS orders)</span>
                </label>
              )}
            </div>

            <div className="mm-modal-footer" style={{ justifyContent: editingOutlet && !editingOutlet.isPrimary ? 'space-between' : 'flex-end' }}>
              {editingOutlet && !editingOutlet.isPrimary && (
                <button
                  type="button"
                  onClick={() => handleDeleteOutlet(editingOutlet)}
                  className="mm-delete-btn"
                  style={{ padding: '0.5rem 0.85rem' }}
                >
                  <Trash2 size={13} />
                  <span>Delete Outlet</span>
                </button>
              )}

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setIsOutletModalOpen(false)}
                  disabled={isSavingOutlet}
                  className="reports-action-btn secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingOutlet || isProcessingLogo}
                  className="btn-admin-nav primary"
                  style={{ padding: '0.55rem 1.1rem', fontSize: '0.82rem' }}
                  id="master-save-outlet-btn"
                >
                  {isSavingOutlet ? <Loader2 size={14} className="spin-slow" /> : <CheckCircle2 size={14} />}
                  <span>{isSavingOutlet ? 'Saving...' : editingOutlet ? 'Save Changes' : 'Create Outlet'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Company Settings Modal */}
      {isSettingsOpen && (
        <div
          className="receipt-modal-backdrop"
          onClick={() => !isSavingSettings && setIsSettingsOpen(false)}
          id="master-settings-modal-backdrop"
        >
          <form
            className="receipt-modal-card mm-form-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveSettings}
          >
            <div className="receipt-modal-head">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                disabled={isSavingSettings}
                className="receipt-close-btn"
              >
                <X size={16} />
              </button>
              <h2 className="receipt-cafe-title">COMPANY SETTINGS</h2>
              <p className="receipt-cafe-meta">
                Rename Parent Company & Update Master Owner Password
              </p>
            </div>

            <div className="mm-modal-body">
              {settingsError && (
                <div className="receipt-status-banner error" style={{ margin: 0 }}>
                  <span>{settingsError}</span>
                </div>
              )}

              <div className="mm-photo-upload-row">
                <img
                  src={settingsCompanyLogo || '/myfoodcart-square.jpg'}
                  alt={settingsCompanyName || 'Company Logo'}
                  className="mm-photo-preview"
                  style={{ objectFit: 'contain', background: '#FFFFFF', padding: '4px' }}
                />
                <div className="mm-photo-upload-controls">
                  <span className="mm-field-label">Main Company Logo</span>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.3rem' }}>
                    <button
                      type="button"
                      onClick={() => companyLogoInputRef.current?.click()}
                      disabled={isProcessingCompanyLogo}
                      className="reports-action-btn bluetooth"
                    >
                      {isProcessingCompanyLogo ? <Loader2 size={13} className="spin-slow" /> : <Upload size={13} />}
                      <span>{isProcessingCompanyLogo ? 'Processing...' : 'Change Logo'}</span>
                    </button>
                    {settingsCompanyLogo !== '/myfoodcart-square.jpg' && (
                      <button
                        type="button"
                        onClick={() => setSettingsCompanyLogo('/myfoodcart-square.jpg')}
                        className="reports-action-btn secondary"
                      >
                        Default
                      </button>
                    )}
                  </div>
                  <input
                    ref={companyLogoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleCompanyLogoUpload}
                    style={{ display: 'none' }}
                  />
                </div>
              </div>

              <div className="mm-field">
                <label className="mm-field-label" htmlFor="settings-company-name">Main Company Name *</label>
                <input
                  id="settings-company-name"
                  type="text"
                  className="mm-input"
                  value={settingsCompanyName}
                  onChange={(e) => setSettingsCompanyName(e.target.value)}
                  required
                />
              </div>

              <div style={{ borderTop: '1px dashed #DFC9A6', paddingTop: '0.75rem' }}>
                <span className="mm-field-label" style={{ display: 'block', marginBottom: '0.45rem' }}>
                  Change Master Password (Optional)
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <input
                    type="password"
                    className="mm-input"
                    placeholder="Current Master Password"
                    value={currentMasterInput}
                    onChange={(e) => setCurrentMasterInput(e.target.value)}
                  />
                  <input
                    type="password"
                    className="mm-input"
                    placeholder="New Master Password (min 6 chars)"
                    value={newMasterPassword}
                    onChange={(e) => setNewMasterPassword(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="mm-modal-footer">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                disabled={isSavingSettings}
                className="reports-action-btn secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingSettings}
                className="btn-admin-nav primary"
                style={{ padding: '0.55rem 1.1rem', fontSize: '0.82rem' }}
                id="settings-save-btn"
              >
                {isSavingSettings ? <Loader2 size={14} className="spin-slow" /> : <CheckCircle2 size={14} />}
                <span>{isSavingSettings ? 'Saving...' : 'Save Settings'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile App 3-Line Master Navigation Drawer */}
      {isMobileMasterMenuOpen && (
        <div
          className="mobile-app-drawer-backdrop no-print"
          onClick={() => setIsMobileMasterMenuOpen(false)}
          id="master-drawer-backdrop"
        >
          <aside
            className="mobile-app-drawer"
            onClick={(e) => e.stopPropagation()}
            aria-label="Master Flow Drawer"
          >
            <div className="mobile-drawer-head">
              <div className="mobile-drawer-brand">
                <div className="master-company-emblem">
                  <img
                    src={companyConfig.companyLogo || '/myfoodcart-square.jpg'}
                    alt={companyConfig.companyName}
                    className="master-company-logo-img"
                  />
                </div>
                <div>
                  <h3>{companyConfig.companyName.toUpperCase()}</h3>
                  <span>Master Flow • All Outlets</span>
                </div>
              </div>
              <button
                type="button"
                className="mobile-drawer-close-btn"
                onClick={() => setIsMobileMasterMenuOpen(false)}
                aria-label="Close Master Menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mobile-drawer-body">
              <div>
                <div className="mobile-drawer-section-label">MASTER ACTIONS</div>
                <div className="mobile-drawer-list">
                  <button
                    type="button"
                    className="mobile-drawer-item"
                    onClick={() => {
                      setIsMobileMasterMenuOpen(false);
                      openCreateOutletModal();
                    }}
                  >
                    <div className="mobile-drawer-item-left">
                      <span className="mobile-drawer-icon">
                        <Plus size={16} />
                      </span>
                      <div className="mobile-drawer-text">
                        <strong>Add Outlet</strong>
                        <span>Create new branch & QR menu</span>
                      </div>
                    </div>
                    <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                  </button>

                  <button
                    type="button"
                    className="mobile-drawer-item"
                    disabled={isSyncingApp}
                    onClick={async () => {
                      if (isSyncingApp) return;
                      setIsSyncingApp(true);
                      setIsMobileMasterMenuOpen(false);
                      showToast('Syncing latest app, orders & menus...');
                      try {
                        await syncAppAndCloudData();
                      } finally {
                        setIsSyncingApp(false);
                      }
                    }}
                    id="master-drawer-sync-app-btn"
                  >
                    <div className="mobile-drawer-item-left">
                      <span className="mobile-drawer-icon">
                        <RefreshCw size={16} className={isSyncingApp ? 'spin-icon' : ''} />
                      </span>
                      <div className="mobile-drawer-text">
                        <strong>{isSyncingApp ? 'Syncing...' : 'Sync'}</strong>
                        <span>Update app, orders, outlets &amp; menus</span>
                      </div>
                    </div>
                    <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                  </button>

                  <button
                    type="button"
                    className="mobile-drawer-item"
                    onClick={() => {
                      setIsMobileMasterMenuOpen(false);
                      handleDownloadCompanyCSV();
                    }}
                  >
                    <div className="mobile-drawer-item-left">
                      <span className="mobile-drawer-icon">
                        <Download size={16} />
                      </span>
                      <div className="mobile-drawer-text">
                        <strong>Export All CSV</strong>
                        <span>Download combined company report</span>
                      </div>
                    </div>
                    <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                  </button>

                  <button
                    type="button"
                    className="mobile-drawer-item"
                    onClick={() => {
                      setIsMobileMasterMenuOpen(false);
                      openSettingsModal();
                    }}
                  >
                    <div className="mobile-drawer-item-left">
                      <span className="mobile-drawer-icon">
                        <Settings size={16} />
                      </span>
                      <div className="mobile-drawer-text">
                        <strong>Company Settings</strong>
                        <span>Edit {companyConfig.companyName} name & password</span>
                      </div>
                    </div>
                    <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                  </button>

                  {canShowInstall && (
                    <button
                      type="button"
                      className="mobile-drawer-item"
                      onClick={async () => {
                        setIsMobileMasterMenuOpen(false);
                        const res = await triggerInstall();
                        if (res?.message) showToast(res.message);
                      }}
                      id="master-drawer-install-btn"
                    >
                      <div className="mobile-drawer-item-left">
                        <span className="mobile-drawer-icon">
                          <Smartphone size={16} />
                        </span>
                        <div className="mobile-drawer-text">
                          <strong>Install Mobile App</strong>
                          <span>Add {companyConfig.companyName} to Home Screen</span>
                        </div>
                      </div>
                      <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mobile-drawer-footer">
              <button
                type="button"
                className="mobile-drawer-item danger"
                onClick={() => {
                  setIsMobileMasterMenuOpen(false);
                  onLockMaster();
                }}
              >
                <div className="mobile-drawer-item-left">
                  <span className="mobile-drawer-icon">
                    <Lock size={16} />
                  </span>
                  <div className="mobile-drawer-text">
                    <strong>Lock Master</strong>
                    <span>Exit Master Flow & require password</span>
                  </div>
                </div>
                <ChevronRight size={15} style={{ opacity: 0.55, flexShrink: 0 }} />
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
