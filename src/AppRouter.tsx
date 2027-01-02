import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { LoginView } from '../components/views/LoginView';
import { routeForView } from './data/routes';
import { LegalView, LEGAL_PAGES } from '../components/views/LegalView';

const lazyWithRetry = <T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) =>
  lazy(() =>
    loader().catch(
      () =>
        new Promise<{ default: T }>((resolve, reject) => {
          setTimeout(() => {
            loader().then(resolve, reject);
          }, 800);
        }),
    ),
  );

const App = lazyWithRetry(() =>
  import('./App').then((m) => ({ default: m.App })),
);
const SignupView = lazyWithRetry(() =>
  import('../components/views/SignupView').then((m) => ({
    default: m.SignupView,
  })),
);
const VerifyEmailView = lazyWithRetry(() =>
  import('../components/views/VerifyEmailView').then((m) => ({
    default: m.VerifyEmailView,
  })),
);
const ResetPasswordView = lazyWithRetry(() =>
  import('../components/views/ResetPasswordView').then((m) => ({
    default: m.ResetPasswordView,
  })),
);
const BetaLandingView = lazyWithRetry(() =>
  import('../components/views/BetaLandingView').then((m) => ({
    default: m.BetaLandingView,
  })),
);
const PublicResearchPage = lazyWithRetry(() =>
  import('./pages/PublicResearchPage').then((m) => ({
    default: m.default,
  })),
);

function parsePublicResearchSlug(pathname: string): string | null | undefined {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/research') return null;
  if (clean.startsWith('/research/')) {
    const rawSlug = clean.slice('/research/'.length);
    if (!rawSlug || rawSlug.includes('/')) return undefined;
    try {
      return decodeURIComponent(rawSlug);
    } catch {
      return rawSlug;
    }
  }
  return undefined;
}

const BootScreen = ({ status }: { status: string }) => (
  <div className="at-boot-screen" role="status" aria-live="polite">
    <img className="at-boot-logo" src="/logo-mark.png" alt="" width={60} height={60} />

    <div className="at-boot-title">
      ANTITODE
    </div>

    <div className="at-boot-status">
      {status}
    </div>

    <div className="at-boot-bar">
      <span />
    </div>
  </div>
);

const PUBLIC_LOGGED_OUT_PATHS = ['/login', '/signup', '/verify-email', '/reset-password', '/beta', ...Object.keys(LEGAL_PAGES)];

export default function AppRouter() {
  const { isAuthenticated, initialized } = useAuth();
  const [currentPath, setCurrentPath] = useState(window.location.pathname);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!initialized) return;

    const pathname = window.location.pathname;

    if (!isAuthenticated) {
      if (parsePublicResearchSlug(pathname) !== undefined) {
        return;
      }
      if (!PUBLIC_LOGGED_OUT_PATHS.includes(pathname)) {
        const search = window.location.search || '';
        const hasRef = Boolean(new URLSearchParams(search).get('ref'));
        if (pathname === '/' && hasRef) {
          window.history.replaceState(
            { view: 'beta' },
            '',
            '/beta' + search,
          );
          setCurrentPath('/beta');
          return;
        }
        window.history.replaceState(
          { view: 'login' },
          '',
          '/login' + search,
        );
        setCurrentPath('/login');
      }
      return;
    }

    /*
     * Authentication has completed.
     * The workspace itself owns route resolution, so AppRouter only
     * needs to move an authenticated user away from public logged-out screens.
     */
    if (LEGAL_PAGES[pathname] || parsePublicResearchSlug(pathname) !== undefined) return; // policy & public research pages stay open when logged in
    if (PUBLIC_LOGGED_OUT_PATHS.includes(pathname) || pathname === '/') {
      const dashboardPath = routeForView('dashboard');

      if (window.location.pathname !== dashboardPath) {
        window.history.replaceState(
          { view: 'dashboard' },
          '',
          dashboardPath + window.location.search,
        );
        setCurrentPath(dashboardPath);
      }
    }
  }, [initialized, isAuthenticated]);

  if (!initialized) {
    return <BootScreen status="Initializing secure session" />;
  }

  // BUG-025: policy pages work for everyone, logged in or not
  if (LEGAL_PAGES[currentPath]) {
    return (
      <LegalView
        path={currentPath}
        onBack={() => {
          if (window.history.length > 1) window.history.back();
          else window.location.href = '/';
        }}
      />
    );
  }

  const publicResearchSlug = parsePublicResearchSlug(currentPath);
  if (publicResearchSlug !== undefined) {
    const navigatePublic = (targetPath: string) => {
      window.history.pushState({}, '', targetPath);
      setCurrentPath(targetPath.split('?')[0]);
    };
    const goSignupFromResearch = (planId?: 'free' | 'basic') => {
      const target = planId ? `/signup?plan=${encodeURIComponent(planId)}` : '/signup';
      navigatePublic(target);
    };
    return (
      <Suspense fallback={<BootScreen status="Loading research" />}>
        <PublicResearchPage
          slug={publicResearchSlug}
          onNavigatePath={navigatePublic}
          onGetStarted={goSignupFromResearch}
          onNavigateToLogin={() => navigatePublic('/login')}
        />
      </Suspense>
    );
  }

  if (!isAuthenticated) {
    const goLogin = () => {
      window.history.pushState({ view: 'login' }, '', '/login' + window.location.search);
      setCurrentPath('/login');
    };

    if (currentPath === '/beta') {
      const goSignup = (planId?: 'free' | 'basic') => {
        const params = new URLSearchParams(window.location.search);
        if (planId) params.set('plan', planId);
        const qs = params.toString();
        const target = '/signup' + (qs ? `?${qs}` : '');
        window.history.pushState({ view: 'signup' }, '', target);
        setCurrentPath('/signup');
      };
      return (
        <Suspense fallback={<BootScreen status="Loading page" />}>
          <BetaLandingView onGetStarted={goSignup} onNavigateToLogin={goLogin} />
        </Suspense>
      );
    }

    if (currentPath === '/signup' || currentPath === '/verify-email' || currentPath === '/reset-password') {
      return (
        <Suspense fallback={<BootScreen status="Loading page" />}>
          {currentPath === '/signup' ? (
            <SignupView onNavigateToLogin={goLogin} />
          ) : currentPath === '/verify-email' ? (
            <VerifyEmailView onNavigateToLogin={goLogin} />
          ) : (
            <ResetPasswordView onNavigateToLogin={goLogin} />
          )}
        </Suspense>
      );
    }

    return (
      <LoginView
        onNavigateToSignup={() => {
          window.history.pushState({ view: 'signup' }, '', '/signup' + window.location.search);
          setCurrentPath('/signup');
        }}
      />
    );
  }

  return (
    <Suspense fallback={<BootScreen status="Loading workspace" />}>
      <App />
    </Suspense>
  );
}
