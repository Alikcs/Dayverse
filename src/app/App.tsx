import { Component, lazy, Suspense, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { HashRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ShieldCheck, RotateCcw, Download, Sparkles } from 'lucide-react';
import { AppProvider } from './AppProvider';
import { useApp } from './AppContext';
import { AppShell } from '../shared/ui/AppShell';
import { appCopy } from './copy';
import { applyTheme } from './theme';
import { appConfig } from './config';
import { useResolvedTheme } from './useResolvedTheme';
import { DayProvider } from './DayProvider';
import { NewsProvider } from './NewsProvider';

const HomePage = lazy(() => import('../pages/HomePage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const SettingsPage = lazy(() => import('../pages/SettingsPage'));
const CalendarPage = lazy(() => import('../pages/CalendarPage'));
const HabitsPage = lazy(() => import('../pages/HabitsPage'));
const DailyPage = lazy(() => import('../pages/DailyPage'));
const NewsPage = lazy(() => import('../pages/NewsPage'));
const NewsPreferencesPage = lazy(() => import('../pages/NewsPreferencesPage'));

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(_error: Error, _info: ErrorInfo) {
    /* No remote telemetry for personal data. */
  }
  render() {
    if (this.state.failed)
      return (
        <main className="recovery-screen">
          <section className="recovery-card fatal-error">
            <ShieldCheck size={32} />
            <h1>{appCopy.fatalTitle}</h1>
            <p>{appCopy.fatalText}</p>
            <button className="button button-primary" onClick={() => location.reload()}>
              {appCopy.reload}
            </button>
          </section>
        </main>
      );
    return this.props.children;
  }
}

function Loading() {
  return (
    <div className="app-loading" role="status">
      <Sparkles size={28} aria-hidden="true" />
      <p>{appCopy.loading}</p>
      <span>{appCopy.loadingHint}</span>
    </div>
  );
}

function RouteFocus() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.getElementById('main-content')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return null;
}

function ReadyApp() {
  const { state, status, error, reset, reload, exportSnapshot } = useApp();
  const resolvedTheme = useResolvedTheme(state.data.settings.theme);
  useEffect(() => {
    if (status !== 'ready') return;
    applyTheme(state.data.settings, resolvedTheme === 'dark');
    document.title = `${state.data.settings.productDisplayName} — ваше пространство`;
  }, [state.data.settings, status, resolvedTheme]);

  if (status === 'loading') return <Loading />;
  if (status === 'recovery')
    return (
      <main className="recovery-screen">
        <section className="recovery-card">
          <ShieldCheck size={32} aria-hidden="true" />
          <p className="eyebrow">{appConfig.defaultName}</p>
          <h1>{appCopy.recoveryTitle}</h1>
          <p>{appCopy.recoveryText}</p>
          {error && (
            <p className="notice notice-error" role="alert">
              {error}
            </p>
          )}
          <div className="recovery-actions">
            <button className="button button-primary" onClick={exportSnapshot}>
              <Download size={18} />
              {appCopy.export}
            </button>
            <button className="button button-secondary" onClick={() => void reload()}>
              <RotateCcw size={18} />
              {appCopy.retry}
            </button>
            <button
              className="button button-danger"
              onClick={() => {
                if (window.confirm(appCopy.resetConfirm)) void reset().catch(() => undefined);
              }}
            >
              {appCopy.reset}
            </button>
          </div>
        </section>
      </main>
    );

  return (
    <HashRouter>
      <DayProvider>
        <NewsProvider>
          <RouteFocus />
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="calendar" element={<CalendarPage />} />
                <Route path="habits" element={<HabitsPage />} />
                <Route path="daily" element={<DailyPage />} />
                <Route path="news" element={<NewsPage />} />
                <Route path="news/preferences" element={<NewsPreferencesPage />} />
                <Route
                  path="*"
                  element={
                    <section className="card">
                      <p className="eyebrow">404</p>
                      <h1>{appCopy.unknownTitle}</h1>
                      <p>{appCopy.unknownText}</p>
                      <Link className="button button-primary" to="/">
                        {appCopy.home}
                      </Link>
                    </section>
                  }
                />
              </Route>
            </Routes>
          </Suspense>
        </NewsProvider>
      </DayProvider>
    </HashRouter>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AppProvider>
          <ReadyApp />
        </AppProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
