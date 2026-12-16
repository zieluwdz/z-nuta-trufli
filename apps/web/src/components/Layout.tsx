import { Link, NavLink, Outlet } from 'react-router-dom';
import { CalendarDays, Dog, Home, Languages, LogOut, Moon, NotebookPen, Settings, Sun, Users, Newspaper, Shield } from 'lucide-react';
import { useEffect } from 'react';
import { useUiStore, applyTheme } from '../store/ui';
import { useI18n } from '../lib/i18n-hook';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/format';

function TopBar() {
  const { t, productName, locale, setLocale } = useI18n();
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-20 border-b bg-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-lg font-semibold tracking-tight">{productName}</div>
          {user ? (
            <Link to="/profile" className="block truncate text-xs text-muted hover:text-accent hover:underline" title={t('profile.title')}>
              {user.name} · {user.role === 'ADMIN' ? t('common.roleAdmin') : t('common.roleClient')}
            </Link>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-ghost !min-h-10 !px-3" onClick={() => setLocale(locale === 'pl' ? 'en' : 'pl')} aria-label={t('action.language')}>
            <Languages size={18} /> <span className="hidden sm:inline">{locale.toUpperCase()}</span>
          </button>
          <button type="button" className="btn-ghost !min-h-10 !px-3" onClick={toggleTheme} aria-label={t('action.theme')}>
            {theme === 'noir' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {user ? (
            <button type="button" className="btn-ghost !min-h-10 !px-3" onClick={() => void logout()} aria-label={t('action.logout')}>
              <LogOut size={18} /> <span className="hidden sm:inline">{t('action.logout')}</span>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}

type NavItem = { to: string; label: string; icon: typeof Home };

function SideNav({ items }: { items: NavItem[] }) {
  return (
    <aside className="hidden w-56 shrink-0 md:block">
      <nav className="sticky top-20 flex flex-col gap-1 p-4">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface-muted hover:text-text')}>
              <Icon size={18} /> {item.label}
            </NavLink>
          );
        })}
      </nav>
    </aside>
  );
}

function BottomNav({ items }: { items: NavItem[] }) {
  const cols = Math.min(Math.max(items.length, 2), 5);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t bg-bg/95 backdrop-blur md:hidden">
      <div className="mx-auto grid max-w-3xl gap-1 px-2 py-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {items.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => cn('flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px]', isActive ? 'bg-accent-soft text-accent' : 'text-muted')}>
              <Icon size={20} />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

export function AppLayout() {
  const theme = useUiStore((s) => s.theme);
  const { locale, t } = useI18n();
  const { user } = useAuth();

  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);

  const isAdmin = user?.role === 'ADMIN';
  const items: NavItem[] = isAdmin
    ? [
        { to: '/admin', label: t('nav.admin'), icon: Shield },
        { to: '/admin/schedule', label: t('nav.adminSchedule'), icon: CalendarDays },
        { to: '/admin/clients', label: t('nav.adminClients'), icon: Users },
        { to: '/admin/blog', label: t('nav.adminBlog'), icon: Newspaper },
        { to: '/admin/settings', label: t('nav.adminSettings'), icon: Settings },
      ]
    : user
      ? [
          { to: '/dashboard', label: t('nav.start'), icon: Home },
          { to: '/dogs', label: t('nav.dogs'), icon: Dog },
          { to: '/calendar', label: t('nav.calendar'), icon: CalendarDays },
          { to: '/', label: t('nav.blog'), icon: Newspaper },
          { to: '/profile', label: t('nav.settings'), icon: Settings },
        ]
      : [
          { to: '/', label: t('nav.blog'), icon: Newspaper },
        ];

  return (
    <div className="min-h-dvh bg-bg text-text">
      <TopBar />
      <div className="mx-auto flex max-w-6xl">
        <SideNav items={items} />
        <main className="min-w-0 flex-1 px-4 py-5 pb-24 md:px-6 md:pb-8">
          <Outlet />
        </main>
      </div>
      <BottomNav items={items} />
      {isAdmin ? (
        <div className="hidden" aria-hidden>
          {/* keep icon import used in some setups */}
          <NotebookPen />
        </div>
      ) : null}
    </div>
  );
}
