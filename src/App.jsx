import React, { useState, useEffect } from 'react';
import CustomerMenu from './components/CustomerMenu';
import RestaurantDashboard from './components/RestaurantDashboard';
import QRGenerator from './components/QRGenerator';
import StaffAuthModal from './components/StaffAuthModal';
import SalesReport from './components/SalesReport';
import { ChefHat, QrCode, Smartphone, ArrowRight, ExternalLink, Lock, BarChart3 } from 'lucide-react';

const AUTH_STORAGE_KEY = 'coc_cafe_authenticated_v1';

export default function App() {
  const [isCafeAuthenticated, setIsCafeAuthenticated] = useState(() => {
    return typeof window !== 'undefined' ? sessionStorage.getItem(AUTH_STORAGE_KEY) === 'true' : false;
  });

  const [activeView, setActiveView] = useState(() => {
    if (typeof window === 'undefined') return 'customer';
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') || params.get('mode');
    const path = window.location.pathname.toLowerCase();
    const isAuth = sessionStorage.getItem(AUTH_STORAGE_KEY) === 'true';

    if ((viewParam === 'kitchen' || viewParam === 'dashboard' || path.includes('/kitchen') || path.includes('/admin')) && isAuth) {
      return 'kitchen';
    }
    if ((viewParam === 'reports' || viewParam === 'analytics' || path.includes('/reports')) && isAuth) {
      return 'reports';
    }
    if ((viewParam === 'qr' || path.includes('/qr')) && isAuth) {
      return 'qr';
    }
    return 'customer';
  });

  const [showAuthModal, setShowAuthModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') || params.get('mode');
    const path = window.location.pathname.toLowerCase();
    const isAuth = sessionStorage.getItem(AUTH_STORAGE_KEY) === 'true';
    const isProtectedTarget = viewParam === 'kitchen' || viewParam === 'dashboard' || 
                              viewParam === 'reports' || viewParam === 'analytics' ||
                              path.includes('/kitchen') || path.includes('/admin') || 
                              viewParam === 'qr' || path.includes('/qr') || path.includes('/reports');
    return !isAuth && isProtectedTarget;
  });

  const [pendingView, setPendingView] = useState(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') || params.get('mode');
    const path = window.location.pathname.toLowerCase();
    const isAuth = sessionStorage.getItem(AUTH_STORAGE_KEY) === 'true';
    if (!isAuth) {
      if (viewParam === 'kitchen' || viewParam === 'dashboard' || path.includes('/kitchen') || path.includes('/admin')) return 'kitchen';
      if (viewParam === 'reports' || viewParam === 'analytics' || path.includes('/reports')) return 'reports';
      if (viewParam === 'qr' || path.includes('/qr')) return 'qr';
    }
    return null;
  });

  const currentRestaurantId = 'court-diyanvi';

  // Listen to browser navigation popstate
  useEffect(() => {
    const handleUrlChange = () => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const viewParam = params.get('view') || params.get('mode');
      const path = window.location.pathname.toLowerCase();
      const isAuth = sessionStorage.getItem(AUTH_STORAGE_KEY) === 'true';

      if (viewParam === 'kitchen' || viewParam === 'dashboard' || path.includes('/kitchen') || path.includes('/admin')) {
        if (isAuth) {
          setActiveView('kitchen');
        } else {
          setPendingView('kitchen');
          setShowAuthModal(true);
        }
      } else if (viewParam === 'reports' || viewParam === 'analytics' || path.includes('/reports')) {
        if (isAuth) {
          setActiveView('reports');
        } else {
          setPendingView('reports');
          setShowAuthModal(true);
        }
      } else if (viewParam === 'qr' || path.includes('/qr')) {
        if (isAuth) {
          setActiveView('qr');
        } else {
          setPendingView('qr');
          setShowAuthModal(true);
        }
      } else {
        setActiveView('customer');
      }
    };

    window.addEventListener('popstate', handleUrlChange);
    return () => window.removeEventListener('popstate', handleUrlChange);
  }, []);

  const navigateTo = (view) => {
    if (view === 'kitchen' || view === 'qr' || view === 'reports') {
      // Check if authenticated
      if (!isCafeAuthenticated) {
        setPendingView(view);
        setShowAuthModal(true);
        return;
      }
    }

    setActiveView(view);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (view === 'customer') {
        url.searchParams.delete('view');
        url.searchParams.delete('mode');
      } else {
        url.searchParams.set('view', view);
      }
      window.history.pushState({}, '', url.toString());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAuthSuccess = () => {
    setIsCafeAuthenticated(true);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(AUTH_STORAGE_KEY, 'true');
    }
    setShowAuthModal(false);
    const target = pendingView || 'kitchen';
    setPendingView(null);
    navigateTo(target);
  };

  const handleAuthCancel = () => {
    setShowAuthModal(false);
    setPendingView(null);
    // If was on kitchen or qr without auth, go back to customer menu
    if (activeView !== 'customer' && !isCafeAuthenticated) {
      setActiveView('customer');
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('view');
        url.searchParams.delete('mode');
        window.history.pushState({}, '', url.toString());
      }
    }
  };

  const handleLockCafe = () => {
    setIsCafeAuthenticated(false);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    }
    navigateTo('customer');
  };

  return (
    <div className={activeView === 'customer' ? 'app-wrapper' : 'cafe-wrapper'}>
      {/* ====================================================================
          1. CUSTOMER (USER) VERSION: ZERO KITCHEN BUTTONS AT TOP
          ==================================================================== */}
      {activeView === 'customer' && (
        <>
          {/* Customer Food Menu with single unified header */}
          <CustomerMenu 
            restaurantId={currentRestaurantId} 
            onOpenStaffPortal={() => navigateTo('kitchen')}
          />

          {/* Customer Footer with Discreet Staff Access */}
          <footer className="customer-clean-footer">
            <div className="footer-brand-info">
              <p className="footer-title">THE COURT OF CRAVINGS</p>
              <p className="footer-sub">Diyanvi Hotel Branch • 100% Pure Veg</p>
            </div>

            <div className="staff-access-box">
              <button 
                className="btn-staff-login"
                onClick={() => navigateTo('kitchen')}
                id="staff-portal-btn"
                title="Protected Cafe Staff Access"
              >
                <Lock size={13} />
                <span>Staff & Kitchen Portal</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </footer>
        </>
      )}

      {/* ====================================================================
          2. CAFE (KITCHEN / STAFF) VERSION: PASSWORD PROTECTED
          ==================================================================== */}
      {activeView === 'kitchen' && isCafeAuthenticated && (
        <div className="cafe-portal-container">
          <header className="cafe-management-bar">
            <div className="cafe-admin-brand">
              <img src="/logo-white.png" alt="The Court Of Cravings" className="nav-logo" />
              <div>
                <h2>THE COURT OF CRAVINGS</h2>
                <p>Diyanvi Hotel Branch • Kitchen Dashboard</p>
              </div>
            </div>

            <div className="cafe-admin-actions">
              <button 
                className={`btn-admin-nav ${activeView === 'reports' ? 'active-nav' : ''}`}
                onClick={() => navigateTo('reports')}
                title="View & Download Sales Reports"
                id="cafe-reports-nav-btn"
              >
                <BarChart3 size={14} />
                <span>Reports</span>
              </button>

              <button 
                className="btn-admin-nav"
                onClick={() => navigateTo('qr')}
                title="View table & counter QR stand"
              >
                <QrCode size={14} />
                <span>QR Stand</span>
              </button>

              <button 
                className="btn-admin-nav primary"
                onClick={() => navigateTo('customer')}
                title="Open diner menu"
              >
                <Smartphone size={14} />
                <span>Menu</span>
                <ExternalLink size={12} />
              </button>

              <button 
                className="btn-admin-nav lock-btn"
                onClick={handleLockCafe}
                title="Lock Kitchen Dashboard"
              >
                <Lock size={13} />
                <span>Lock</span>
              </button>
            </div>
          </header>

          <RestaurantDashboard 
            currentRestaurantId={currentRestaurantId}
            onBackToMenu={() => navigateTo('customer')}
            onOpenReports={() => navigateTo('reports')}
          />
        </div>
      )}

      {/* ====================================================================
          3. CAFE SALES & ORDERS REPORTS VIEW (VIEW & DOWNLOAD)
          ==================================================================== */}
      {activeView === 'reports' && isCafeAuthenticated && (
        <div className="cafe-portal-container reports-container">
          <header className="cafe-management-bar no-print">
            <div className="cafe-admin-brand">
              <img src="/logo-white.png" alt="The Court Of Cravings" className="nav-logo" />
              <div>
                <h2>THE COURT OF CRAVINGS</h2>
                <p>Sales, Revenue & Orders Audit Report</p>
              </div>
            </div>

            <div className="cafe-admin-actions">
              <button 
                className="btn-admin-nav"
                onClick={() => navigateTo('kitchen')}
                title="Live Kitchen Feed"
              >
                <ChefHat size={14} />
                <span>Kitchen</span>
              </button>

              <button 
                className="btn-admin-nav"
                onClick={() => navigateTo('qr')}
                title="View QR Stand"
              >
                <QrCode size={14} />
                <span>QR Stand</span>
              </button>

              <button 
                className="btn-admin-nav primary"
                onClick={() => navigateTo('customer')}
                title="Open diner menu"
              >
                <Smartphone size={14} />
                <span>Menu</span>
              </button>

              <button 
                className="btn-admin-nav lock-btn"
                onClick={handleLockCafe}
                title="Lock Cafe Portal"
              >
                <Lock size={13} />
                <span>Lock</span>
              </button>
            </div>
          </header>

          <SalesReport 
            currentRestaurantId={currentRestaurantId}
            onBackToKitchen={() => navigateTo('kitchen')}
            onBackToMenu={() => navigateTo('customer')}
          />
        </div>
      )}

      {/* ====================================================================
          4. CAFE QR CODE STAND VIEW
          ==================================================================== */}
      {activeView === 'qr' && isCafeAuthenticated && (
        <div className="cafe-portal-container">
          <header className="cafe-management-bar">
            <div className="cafe-admin-brand">
              <img src="/logo-white.png" alt="The Court Of Cravings" className="nav-logo" />
              <div>
                <h2>THE COURT OF CRAVINGS</h2>
                <p>Official QR Code Stand • Diyanvi Hotel</p>
              </div>
            </div>

            <div className="cafe-admin-actions">
              <button 
                className="btn-admin-nav"
                onClick={() => navigateTo('kitchen')}
              >
                <ChefHat size={14} />
                <span>Kitchen</span>
              </button>

              <button 
                className="btn-admin-nav"
                onClick={() => navigateTo('reports')}
                title="View & Download Reports"
              >
                <BarChart3 size={14} />
                <span>Reports</span>
              </button>

              <button 
                className="btn-admin-nav primary"
                onClick={() => navigateTo('customer')}
              >
                <Smartphone size={14} />
                <span>Menu</span>
              </button>

              <button 
                className="btn-admin-nav lock-btn"
                onClick={handleLockCafe}
                title="Lock Dashboard"
              >
                <Lock size={13} />
                <span>Lock</span>
              </button>
            </div>
          </header>

          <QRGenerator 
            onOpenCustomerMenu={() => navigateTo('customer')}
          />
        </div>
      )}

      {/* ====================================================================
          4. TOUCH PIN PAD AUTHENTICATION MODAL
          ==================================================================== */}
      <StaffAuthModal 
        isOpen={showAuthModal}
        onSuccess={handleAuthSuccess}
        onCancel={handleAuthCancel}
      />
    </div>
  );
}
