/** First paint route — mirrors checkOnboarding() without async Stripe verify. */
export function getInitialAppView() {
  if (typeof window === 'undefined') return 'landing';

  const urlParams = new URLSearchParams(window.location.search);
  const chatParam = urlParams.get('chat') || urlParams.get('model');
  if (chatParam || window.location.pathname.startsWith('/chat/')) return 'public_chat';

  if (urlParams.get('trial')) return 'onboarding';

  if (urlParams.get('status') === 'success' && urlParams.get('session_id')) return 'loading';

  const viewParam = urlParams.get('view') || urlParams.get('admin');
  if (viewParam === 'onboarding') return 'onboarding';

  const isAuth =
    localStorage.getItem('admin_authenticated') === 'true' &&
    Boolean(localStorage.getItem('auth_token'));
  const savedView = localStorage.getItem('app_view');
  if (isAuth && (savedView === 'dashboard' || viewParam === 'dashboard' || viewParam === '1')) {
    return 'dashboard';
  }

  return 'landing';
}