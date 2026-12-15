import React, { useState, useEffect, useTransition, Suspense, lazy } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import Navbar from './components/Navbar';
import BrandLogo from './components/BrandLogo';
import BottomNav from './components/BottomNav';
import LandingPage from './pages/LandingPage';
import MessagesPage from './pages/MessagesPage';
import BookingsPage from './pages/BookingsPage';
import { getPendingReviews, approveReview, rejectReview, getWeeklyCharge, loginAccount, verifyStripeSession, recordAffiliateClick } from './services/api';
import { wsService } from './services/websocket';

import { getInitialAppView } from './appView';

const SimulatorModal = lazy(() => import('./components/SimulatorModal'));
const InstallPrompt = lazy(() => import('./components/InstallPrompt'));
const QueuePage = lazy(() => import('./pages/QueuePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const OnboardingFlow = lazy(() => import('./pages/OnboardingFlow'));
const PublicChatPage = lazy(() => import('./pages/PublicChatPage'));

const preloadSettings = () => import('./pages/SettingsPage');

export default function App() {
  // App view: 'landing' | 'onboarding' | 'dashboard' | 'public_chat'
  const [appView, setAppView] = useState(getInitialAppView);
  const [chatModelName, setChatModelName] = useState('Anna');
  const [weeklyCharge, setWeeklyCharge] = useState(0.30);

  const [activeTab, setActiveTab] = useState('messages');
  const [isTabPending, startTabTransition] = useTransition();
  const [chatSessionId, setChatSessionId] = useState(null);
  const [messageFilter, setMessageFilter] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [isInstallOpen, setIsInstallOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [tabsReady, setTabsReady] = useState(false);

  const switchTab = (tab) => {
    if (tab === 'settings') preloadSettings();
    startTabTransition(() => setActiveTab(tab));
  };

  // Admin / Member Login Modal state
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [emailInput, setEmailInput] = useState(() => localStorage.getItem('onboarding_email') || '');
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [pendingView, setPendingView] = useState(null);

  // Check onboarding status in background on mount
  useEffect(() => {
    checkOnboarding();
  }, []);

  const checkOnboarding = async () => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const viewParam = urlParams.get('view') || urlParams.get('admin');
      const tabParam = urlParams.get('tab');
      const chatParam = urlParams.get('chat') || urlParams.get('model');
      const statusParam = urlParams.get('status');
      const sessionIdParam = urlParams.get('session_id');
      const isAuth = localStorage.getItem('admin_authenticated') === 'true' && Boolean(localStorage.getItem('auth_token'));
      const savedView = localStorage.getItem('app_view');

      getWeeklyCharge().then(data => setWeeklyCharge(data.weekly_charge || 45.00)).catch(() => {});

      const refParam = (urlParams.get('ref') || '').trim().toLowerCase();
      if (refParam) {
        localStorage.setItem('hablachat_ref', refParam);
        if (localStorage.getItem('hablachat_ref_clicked') !== refParam) {
          recordAffiliateClick(refParam)
            .then(() => localStorage.setItem('hablachat_ref_clicked', refParam))
            .catch(() => {});
        }
      }

      if (chatParam || window.location.pathname.startsWith('/chat/')) {
        const pathName = window.location.pathname.replace('/chat/', '');
        const targetName = chatParam || pathName || 'Anna';
        setChatModelName(targetName);
        setAppView('public_chat');
        return;
      }

      const trialParam = urlParams.get('trial');
      if (trialParam) {
        sessionStorage.setItem('trial_token', trialParam);
        setAppView('onboarding');
        return;
      }

      if (statusParam === 'success' && sessionIdParam) {
        try {
          const verified = await verifyStripeSession(sessionIdParam);
          if (verified?.access_token) {
            localStorage.setItem('auth_token', verified.access_token);
            localStorage.setItem('admin_authenticated', 'true');
            localStorage.setItem('is_master_admin', 'false');
            localStorage.setItem('app_view', 'dashboard');
            if (verified.email) localStorage.setItem('onboarding_email', verified.email);
            if (verified.model_name) localStorage.setItem('onboarding_model_name', verified.model_name);
            localStorage.setItem('hc_need_setup', '1');
            setActiveTab('settings');
            showToast('✅ Payment verified! Complete your 6-step setup below.');
            setAppView('dashboard');
            return;
          }
        } catch (err) {
          console.error('Stripe session verification failed:', err);
        }
      }

      if (isAuth && (savedView === 'dashboard' || viewParam === 'dashboard' || viewParam === '1')) {
        if (tabParam === 'settings') setActiveTab('settings');
        setAppView('dashboard');
      } else if (viewParam === 'onboarding') {
        setAppView('onboarding');
      }
    } catch (err) {
      console.error('Error checking onboarding status:', err);
    }
  };

  // Keep Messages + Bookings mounted once so tab switches stay instant
  useEffect(() => {
    if (appView === 'dashboard') setTabsReady(true);
  }, [appView]);

  // Manage dashboard WebSocket & visibility-aware polling cleanly (no leaked intervals)
  useEffect(() => {
    if (appView !== 'dashboard') return;

    fetchReviews();
    wsService.connect();
    // Warm settings chunk in the background for seamless later open
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(() => preloadSettings(), { timeout: 2500 })
      : setTimeout(preloadSettings, 1200);

    const unsubscribe = wsService.subscribe((msg) => {
      if (msg.event === 'CONNECTED') {
        setIsConnected(true);
      } else if (msg.event === 'DISCONNECTED') {
        setIsConnected(false);
      } else if (msg.event === 'NEW_REVIEW_ITEM') {
        showToast(`🚨 New Review Item from ${msg.data?.client_name || 'Client'}`);
        fetchReviews();
      } else if (msg.event === 'BOOKING_CREATED') {
        const d = msg.data || {};
        const bits = [
          d.client_name || 'Client',
          d.booking_time ? `${d.booking_date || 'Today'} @ ${d.booking_time}` : null,
          d.duration_minutes ? `${d.duration_minutes} mins` : null,
          d.notes || null,
        ].filter(Boolean);
        showToast(`📅 Booking: ${bits.join(' · ')}`);
      } else if (msg.event === 'REVIEW_RESOLVED' || msg.event === 'MESSAGE_RECEIVED') {
        fetchReviews();
      }
    });

    const interval = setInterval(() => {
      if (!document.hidden) {
        fetchReviews();
      }
    }, 8000);

    const onVisibility = () => {
      if (!document.hidden) fetchReviews();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof unsubscribe === 'function') unsubscribe();
      if (window.cancelIdleCallback && typeof idle === 'number') window.cancelIdleCallback(idle);
      else clearTimeout(idle);
    };
  }, [appView]);

  const fetchReviews = async () => {
    try {
      const data = await getPendingReviews();
      setReviews(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching review queue:', err);
      setReviews([]);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleApprove = async (reviewId, customReply) => {
    try {
      await approveReview(reviewId, customReply);
      showToast('✅ Reply approved & sent via Telnyx!');
      fetchReviews();
    } catch (err) {
      console.error('Error approving review:', err);
    }
  };

  const handleReject = async (reviewId) => {
    try {
      await rejectReview(reviewId);
      showToast('🚫 AI draft rejected. Opened live manager takeover.');
      fetchReviews();
    } catch (err) {
      console.error('Error rejecting review:', err);
    }
  };

  const switchView = (view) => {
    if (view === 'dashboard') {
      const isAuth = localStorage.getItem('admin_authenticated') === 'true' && Boolean(localStorage.getItem('auth_token'));
      if (!isAuth) {
        setPendingView('dashboard');
        setIsPinModalOpen(true);
        return;
      }
    }
    localStorage.setItem('app_view', view);
    setAppView(view);
    if (view === 'landing') {
      window.scrollTo(0, 0);
    }
  };

  const handlePinSubmit = async (e) => {
    e.preventDefault();
    if (!pinInput.trim()) {
      setPinError('Please enter your password or PIN.');
      return;
    }
    setLoginLoading(true);
    setPinError('');
    try {
      const res = await loginAccount(emailInput.trim(), pinInput.trim());
      if (res.access_token) {
        localStorage.setItem('auth_token', res.access_token);
      }
      localStorage.setItem('admin_authenticated', 'true');
      localStorage.setItem('is_master_admin', res.role === 'master_admin' ? 'true' : 'false');
      if (res.email) localStorage.setItem('onboarding_email', res.email);
      if (res.model_name) localStorage.setItem('onboarding_model_name', res.model_name);
      localStorage.setItem('app_view', 'dashboard');
      setIsPinModalOpen(false);
      setPinInput('');
      setPinError('');
      const targetView = pendingView || 'dashboard';
      setAppView(targetView);
    } catch (err) {
      // Fallback check for locally customized Master Passcode if offline
      const savedMasterPasscode = localStorage.getItem('master_admin_passcode');
      if (!emailInput.trim() && savedMasterPasscode && pinInput.trim() === savedMasterPasscode) {
        localStorage.setItem('admin_authenticated', 'true');
        localStorage.setItem('is_master_admin', 'true');
        localStorage.setItem('app_view', 'dashboard');
        setIsPinModalOpen(false);
        setPinInput('');
        setPinError('');
        setAppView('dashboard');
      } else {
        const msg = err.response?.data?.detail || 'Incorrect email or password/PIN.';
        setPinError(msg);
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('admin_authenticated');
    localStorage.removeItem('is_master_admin');
    localStorage.removeItem('app_view');
    sessionStorage.clear();
    setPinInput('');
    setPinError('');
    setIsPinModalOpen(false);
    setAppView('landing');
    setToastMessage('🔒 Logged out cleanly.');
  };

  const handleOnboardingComplete = (targetTab = 'settings') => {
    localStorage.setItem('admin_authenticated', 'true');
    localStorage.setItem('app_view', 'dashboard');
    if (targetTab) setActiveTab(targetTab);
    switchView('dashboard');
  };

  // ─── Loading Screen ───
  if (appView === 'loading') {
    return (
      <div className="min-h-screen bg-[#100a0e] flex items-center justify-center">
        <div className="text-center">
          <BrandLogo className="mx-auto mb-4 h-14" />
          <p className="text-[#bfb0b9] text-xs">Loading...</p>
        </div>
      </div>
    );
  }

  // ─── Landing Page ───
  if (appView === 'landing') {
    return (
      <div className="min-h-screen bg-[#100a0e] relative">
        <LandingPage
          onGetStarted={() => switchView('onboarding')}
          onOpenAdmin={() => switchView('dashboard')}
          weeklyCharge={weeklyCharge}
        />

        {/* Member & Manager Login Modal */}
        {isPinModalOpen && (
          <div className="fixed inset-0 z-50 bg-[#100a0e]/85 backdrop-blur-md flex items-center justify-center p-4">
            <div className="glass-card w-full max-w-sm p-6 rounded-3xl border border-[#49303d] text-center animate-fade-in-up shadow-2xl">
              <BrandLogo className="mx-auto mb-3 h-14" />
              <h3 className="hc-serif font-semibold text-lg text-[#fff5f7] mb-1">Sign In to HablaChat</h3>
              <p className="text-xs text-[#bfb0b9] mb-4">Enter your registered email &amp; password/PIN</p>

              <form onSubmit={handlePinSubmit} className="space-y-3 text-left">
                <div>
                  <label className="block text-[11px] text-[#bfb0b9] mb-1">Email</label>
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      setPinError('');
                    }}
                    placeholder="anna@example.com (blank for Master Admin)"
                    className="w-full text-xs bg-[#100a0e] border border-[#49303d] rounded-xl px-3.5 py-2.5 text-[#fff5f7] placeholder:text-[#bfb0b9]/40 focus:outline-none focus:border-[#ed87a5]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#bfb0b9] mb-1">Password or PIN</label>
                  <div className="relative">
                    <input
                      type={showPin ? 'text' : 'password'}
                      maxLength={32}
                      value={pinInput}
                      onChange={(e) => {
                        setPinInput(e.target.value);
                        setPinError('');
                      }}
                      placeholder="Enter password or PIN"
                      className="w-full text-sm font-semibold bg-[#100a0e] border border-[#49303d] rounded-xl pl-3.5 pr-10 py-2.5 text-[#fff5f7] focus:outline-none focus:border-[#ed87a5]"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      className="absolute right-3 top-2.5 text-[#bfb0b9] hover:text-[#fff5f7]"
                      aria-label={showPin ? 'Hide password' : 'Show password'}
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {pinError && (
                  <p className="text-[#ed87a5] text-xs font-semibold text-center">{pinError}</p>
                )}

                <div className="text-right">
                  <button
                    type="button"
                    onClick={() => setShowForgotHelp((v) => !v)}
                    className="text-[11px] text-[#f5a9bf] hover:underline"
                  >
                    Forgot password / PIN?
                  </button>
                </div>

                {showForgotHelp && (
                  <p className="text-[11px] text-[#bfb0b9] bg-[#1c131c] border border-[#49303d] rounded-xl p-2.5">
                    Message your Agency Manager or HablaChat Support with your registered email to reset your password/PIN.
                  </p>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsPinModalOpen(false)}
                    className="flex-1 bg-[#241722] hover:border-[#ed87a5] border border-[#49303d] text-[#bfb0b9] text-xs font-bold py-3 rounded-xl transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loginLoading}
                    className="flex-1 hc-primary text-xs py-3 rounded-xl shadow-lg transition disabled:opacity-60"
                  >
                    {loginLoading ? 'Signing in...' : 'Sign In'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  const routeFallback = (
    <div className="min-h-[40vh] flex items-center justify-center text-xs text-[#bfb0b9]">
      Loading…
    </div>
  );

  // ─── Direct AI Web Chat ───
  if (appView === 'public_chat') {
    return (
      <Suspense fallback={routeFallback}>
        <PublicChatPage modelName={chatModelName} />
      </Suspense>
    );
  }

  // ─── Onboarding Flow ───
  if (appView === 'onboarding') {
    return (
      <Suspense fallback={routeFallback}>
        <OnboardingFlow
          onComplete={handleOnboardingComplete}
          onBack={() => switchView('landing')}
        />
      </Suspense>
    );
  }

  // ─── Main Dashboard ───
  return (
    <div className="min-h-screen bg-[#100a0e] text-[#fff5f7] flex flex-col max-w-md md:max-w-7xl mx-auto relative shadow-2xl transition-all duration-300">
      {/* Top Navbar */}
      <Navbar
        isConnected={isConnected}
        onViewLanding={() => switchView('landing')}
        onLogout={handleLogout}
      />

      {/* Real-time Toast Alert */}
      {toastMessage && (
        <div className="fixed top-16 left-4 right-4 z-50 max-w-md mx-auto bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold py-2.5 px-4 rounded-xl shadow-xl flex items-center justify-between border border-emerald-400/40 animate-bounce">
          <span>{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-white/80 hover:text-white">✕</button>
        </div>
      )}

      {/* Main Page Content — keep core tabs mounted so Messages ↔ Bookings feels instant */}
      <main className={`flex-1 p-4 overflow-y-auto ${isTabPending ? 'opacity-95' : ''}`}>
        {tabsReady && (
          <>
            <div className={activeTab === 'messages' ? 'block' : 'hidden'} aria-hidden={activeTab !== 'messages'}>
              <MessagesPage
                focusSessionId={chatSessionId}
                onFocusHandled={() => setChatSessionId(null)}
                filterClientId={messageFilter?.id || null}
                filterClientName={messageFilter?.name || ''}
                onClearFilter={() => setMessageFilter(null)}
              />
            </div>
            <div className={activeTab === 'bookings' ? 'block' : 'hidden'} aria-hidden={activeTab !== 'bookings'}>
              <BookingsPage
                onOpenChat={(sessionId) => {
                  setChatSessionId(sessionId);
                  switchTab('messages');
                }}
              />
            </div>
          </>
        )}
        <Suspense fallback={routeFallback}>
          {activeTab === 'queue' && (
            <QueuePage
              reviews={reviews}
              onApprove={handleApprove}
              onReject={handleReject}
              onOpenSimulator={() => setIsSimulatorOpen(true)}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsPage
              onOpenChats={(client) => {
                setMessageFilter({ id: client.id, name: client.model_name || 'Account' });
                switchTab('messages');
              }}
            />
          )}
        </Suspense>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={switchTab}
        pendingReviewCount={reviews.length}
        onPrefetchTab={(tab) => {
          if (tab === 'settings') preloadSettings();
        }}
      />

      {/* Interactive Simulator Modal */}
      <Suspense fallback={null}>
        {isSimulatorOpen && (
          <SimulatorModal
            isOpen={isSimulatorOpen}
            onClose={() => setIsSimulatorOpen(false)}
            onSuccess={() => fetchReviews()}
          />
        )}

        {/* PWA Mobile Installation Guide Modal */}
        {isInstallOpen && (
          <InstallPrompt
            isOpen={isInstallOpen}
            onClose={() => setIsInstallOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
