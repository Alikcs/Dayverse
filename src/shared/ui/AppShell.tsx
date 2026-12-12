import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CalendarDays,
  CircleCheck,
  Ellipsis,
  House,
  LockKeyhole,
  Moon,
  Newspaper,
  Settings2,
  Sparkle,
  Sparkles,
  Sun,
  UserRound,
} from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { useResolvedTheme } from '../../app/useResolvedTheme';
import { ru } from '../i18n/ru';
import { calendarHabits } from '../i18n/calendarHabits';
import { daily } from '../i18n/daily';
import { news } from '../i18n/news';
import { Avatar } from './Avatar';
import { Notice } from './Notice';
import { Button } from './Button';
import { useToday } from './useToday';
import { Dialog } from './Dialog';

const navigation = [
  { to: '/', label: ru.app.overview, Icon: House },
  { to: '/calendar', label: calendarHabits.nav.calendar, Icon: CalendarDays },
  { to: '/habits', label: calendarHabits.nav.habits, Icon: CircleCheck },
  { to: '/news', label: news.nav, Icon: Newspaper },
  { to: '/daily', label: daily.nav, Icon: Sparkles },
  { to: '/profile', label: ru.app.profile, Icon: UserRound },
  { to: '/settings', label: ru.app.settings, Icon: Settings2 },
];

export default function AppShell() {
  const { state, avatarUrl, updateSettings, saving, error, clearError, conflict, reload } =
    useApp();
  const { profile, settings } = state.data;
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();
  const mainRef = useRef<HTMLElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const { now } = useToday(settings.timeZone);
  const date = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: settings.timeZone,
  }).format(now);
  const currentPage = pathname.startsWith('/news/')
    ? 'Параметры подборки'
    : (navigation.find((item) => item.to === pathname)?.label ?? ru.app.overview);
  const dark = useResolvedTheme(settings.theme) === 'dark';
  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  const switchTheme = async () => {
    try {
      await updateSettings({ ...settings, theme: dark ? 'light' : 'dark' });
    } catch {
      /* The provider presents a persistent error. */
    }
  };

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        {ru.app.skip}
      </a>
      <aside className="sidebar">
        <Link
          to="/"
          className="brand"
          aria-label={`${settings.productDisplayName} · ${ru.app.overview}`}
        >
          <span className="brand__mark" aria-hidden="true">
            <Sparkle size={27} strokeWidth={1.6} />
          </span>
          <span className="brand__copy">
            <strong>{settings.productDisplayName}</strong>
            <span>{ru.app.subtitle}</span>
          </span>
        </Link>
        <nav className="sidebar__nav" aria-label={ru.app.navigation}>
          {navigation.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}
              title={label}
            >
              <Icon size={21} strokeWidth={1.7} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__bottom">
          <div className="sidebar__note">
            <span className="sidebar__note-icon" aria-hidden="true">
              <LockKeyhole size={18} />
            </span>
            <span>
              {ru.app.yourSpace}
              <small>{ru.app.local}</small>
            </span>
          </div>
          <Link to="/profile" className="sidebar__profile">
            <Avatar src={avatarUrl} name={profile.displayName} size="small" />
            <span>
              {profile.displayName || ru.app.yourProfile}
              <small>{ru.app.subtitle}</small>
            </span>
          </Link>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar__breadcrumb">
            <span className="topbar__space">{settings.productDisplayName}</span>
            <span className="topbar__divider" aria-hidden="true">
              /
            </span>
            <span>{currentPage}</span>
          </div>
          <div className="topbar__actions">
            <span className="topbar__date">{date}</span>
            <button
              className="icon-button theme-toggle"
              onClick={() => void switchTheme()}
              type="button"
              disabled={saving || conflict}
              aria-label={dark ? ru.app.switchLight : ru.app.switchDark}
            >
              {dark ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
            </button>
            <Link className="topbar__avatar" to="/profile" aria-label={ru.app.yourProfile}>
              <Avatar src={avatarUrl} name={profile.displayName} size="small" />
            </Link>
          </div>
        </header>
        <motion.main
          key={pathname}
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="main-content"
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
        >
          {conflict && (
            <Notice variant="error" title={ru.app.conflictTitle}>
              <p>{ru.app.conflictBody}</p>
              <Button
                variant="secondary"
                size="small"
                onClick={() => {
                  void reload().catch(() => undefined);
                }}
              >
                {ru.app.reload}
              </Button>
            </Notice>
          )}
          {error && (
            <Notice variant="error" title={ru.app.errorTitle} onDismiss={clearError}>
              {error}
            </Notice>
          )}
          <Outlet />
          <footer className="workspace-footer">
            <span className="footer-star" aria-hidden="true">
              ✦
            </span>
            {ru.app.footer}
            <span className="workspace-footer__local">
              <LockKeyhole size={13} aria-hidden="true" />
              {ru.app.localShort}
            </span>
          </footer>
        </motion.main>
      </div>
      <nav className="mobile-nav" aria-label={ru.app.mobileNavigation}>
        {navigation.slice(0, 4).map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `mobile-nav__link ${isActive ? 'mobile-nav__link--active' : ''}`
            }
          >
            <Icon size={21} strokeWidth={1.7} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
        <button
          className={`mobile-nav__link ${pathname === '/daily' || pathname === '/profile' || pathname === '/settings' ? 'mobile-nav__link--active' : ''}`}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
        >
          <Ellipsis size={21} strokeWidth={1.7} aria-hidden="true" />
          <span>{calendarHabits.nav.more}</span>
        </button>
      </nav>
      <Dialog
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={calendarHabits.nav.moreTitle}
      >
        <nav className="more-menu-links" aria-label={calendarHabits.nav.moreTitle}>
          <Link to="/daily" onClick={() => setMoreOpen(false)}>
            <Sparkles size={20} aria-hidden="true" />
            {daily.nav}
          </Link>
          <Link to="/profile" onClick={() => setMoreOpen(false)}>
            <UserRound size={20} aria-hidden="true" />
            {ru.app.profile}
          </Link>
          <Link to="/settings" onClick={() => setMoreOpen(false)}>
            <Settings2 size={20} aria-hidden="true" />
            {ru.app.settings}
          </Link>
        </nav>
      </Dialog>
    </div>
  );
}

export { AppShell };
