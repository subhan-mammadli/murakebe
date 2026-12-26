import {
  ArrowLeft,
  History,
  Languages,
  ListTodo,
  Moon,
  NotebookPen,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { LanguageMenu } from '@/components/LanguageMenu';
import { MurakebeLogo } from '@/components/nisbet';
import { isKidsEdition } from '@/lib/native';
import { toggleThemeMode, useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

export function Brand({ className }: { className?: string }) {
  const { t } = useTranslation();
  const kids = isKidsEdition();

  return (
    <Link
      to="/"
      aria-label={kids ? 'Murakebe Kids home' : t('common.home')}
      className={cn('nisbet-nav-brand shrink-0', className)}
      style={{ textDecoration: 'none' }}
    >
      <MurakebeLogo size={30} />
      <span className="brand-wordmark">
        MURAKEBE{kids ? <span style={{ color: 'var(--nb-turkuaz)' }}> KIDS</span> : null}
      </span>
      {kids ? null : (
        <span className="nisbet-arabic-ui hidden lg:inline" lang="ar" dir="rtl">
          مراقبة
        </span>
      )}
    </Link>
  );
}

const ITEMS = [
  {
    to: '/history',
    labelKey: 'common.history',
    icon: History,
    match: (path: string) => path.startsWith('/history'),
  },
  {
    to: '/tasks',
    labelKey: 'tasks.nav',
    icon: ListTodo,
    match: (path: string) => path.startsWith('/tasks'),
  },
  {
    to: '/notes',
    labelKey: 'notes.nav',
    icon: NotebookPen,
    match: (path: string) => path.startsWith('/notes'),
  },
  {
    to: '/words',
    labelKey: 'words.nav',
    icon: Languages,
    match: (path: string) => path.startsWith('/words'),
  },
  {
    to: '/spiritual',
    labelKey: 'spiritual.nav',
    icon: Sparkles,
    match: (path: string) => path.startsWith('/spiritual'),
  },
  {
    to: '/settings',
    labelKey: 'common.settings',
    icon: Settings,
    match: (path: string) => path.startsWith('/settings'),
  },
] as const;

/** Mobile bottom bar holds at most five items (NISBET mobile rule). */
const MOBILE_ITEMS = ITEMS.filter((item) => item.to !== '/history');

interface SiteHeaderProps {
  children?: ReactNode;
  back?: boolean;
  bordered?: boolean;
  className?: string;
}

/**
 * NISBET navbar (60px, lapis-deep): octagon brand, chamfered icon links and
 * the Mürekkep/Aharî switch. On phones the links move to the 56px bottom bar.
 */
export function SiteHeader({
  children,
  back = false,
  bordered = true,
  className,
}: SiteHeaderProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { mode } = useTheme();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (bordered) return;
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [bordered]);

  const goBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <>
      <header
        className={cn(
          'nisbet-nav sticky top-0 z-40 w-full',
          !bordered && 'nisbet-nav--floating',
          !bordered && scrolled && 'nisbet-nav--scrolled',
          className,
        )}
      >
        <div className="flex shrink-0 items-center">
          {back ? (
            <button
              type="button"
              onClick={goBack}
              aria-label={t('common.back')}
              className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost"
            >
              <ArrowLeft size={18} strokeWidth={1.6} aria-hidden="true" />
            </button>
          ) : (
            <Brand />
          )}
        </div>

        {children ? (
          <div className="flex min-w-0 flex-1 justify-center px-2 sm:px-6">{children}</div>
        ) : null}

        <nav aria-label={t('nav.label')} className="nisbet-nav-links ml-auto hidden md:flex">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.match(location.pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label={t(item.labelKey)}
                title={t(item.labelKey)}
                aria-current={active ? 'page' : undefined}
                className={cn('nisbet-nav-link', active && 'nisbet-nav-link--active')}
                style={{ width: 36, justifyContent: 'center', padding: 0 }}
              >
                <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          <Link
            to="/history"
            aria-label={t('common.history')}
            title={t('common.history')}
            className="mobile-history-link nisbet-btn nisbet-btn--icon nisbet-btn--ghost"
          >
            <History size={16} strokeWidth={1.5} aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={toggleThemeMode}
            aria-label={mode === 'dark' ? t('theme.toLight') : t('theme.toDark')}
            title={mode === 'dark' ? t('theme.toLight') : t('theme.toDark')}
            className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost nav-theme-toggle"
          >
            {mode === 'dark' ? (
              <Sun size={16} strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Moon size={16} strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>
          <LanguageMenu />
        </div>
      </header>

      <nav
        aria-label={t('nav.label')}
        className="nisbet-bottom-nav fixed inset-x-0 bottom-0 z-40 md:hidden"
      >
        {MOBILE_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.match(location.pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-label={t(item.labelKey)}
              aria-current={active ? 'page' : undefined}
              className={cn('nisbet-bottom-nav-item', active && 'nisbet-bottom-nav-item--active')}
            >
              <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
              <span>{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
