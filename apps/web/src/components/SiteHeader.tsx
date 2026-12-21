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
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { LanguageMenu } from '@/components/LanguageMenu';
import { MARK_PATHS } from '@/components/MurakebeMark';
import { Octagon } from '@/components/nisbet';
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
      className={cn('group flex shrink-0 items-center gap-2.5', className)}
    >
      {/* NISBET nav brand: an octagon mark, an uppercase sans wordmark, and
          the Arabic name in the reading face with no tracking. */}
      <Octagon size={26} fill="var(--nb-bg-recessed)" stroke="var(--nb-altin)">
        <svg viewBox="0 0 96 96" width={16} height={16} aria-hidden="true">
          <path d={MARK_PATHS.COMPACT} fill="var(--nb-altin)" strokeLinejoin="round" />
          <path d={MARK_PATHS.PLAY} fill="var(--nb-turkuaz)" />
        </svg>
      </Octagon>
      <span className="nb-brand-word">
        MURAKEBE{kids ? <span className="text-gold"> KIDS</span> : null}
      </span>
      {kids ? null : (
        <span className="arabic-mark hidden text-[15px] text-muted sm:inline" lang="ar" dir="rtl">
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
    shortKey: 'common.history',
    icon: History,
    match: (path: string) => path.startsWith('/history'),
  },
  {
    to: '/tasks',
    labelKey: 'tasks.nav',
    shortKey: 'tasks.nav',
    icon: ListTodo,
    match: (path: string) => path.startsWith('/tasks'),
  },
  {
    to: '/notes',
    labelKey: 'notes.nav',
    shortKey: 'notes.nav',
    icon: NotebookPen,
    match: (path: string) => path.startsWith('/notes'),
  },
  {
    to: '/words',
    labelKey: 'words.nav',
    shortKey: 'words.nav',
    icon: Languages,
    match: (path: string) => path.startsWith('/words'),
  },
  {
    to: '/spiritual',
    labelKey: 'spiritual.nav',
    shortKey: 'spiritual.nav',
    icon: Sparkles,
    match: (path: string) => path.startsWith('/spiritual'),
  },
  {
    to: '/settings',
    labelKey: 'common.settings',
    shortKey: 'common.settings',
    icon: Settings,
    match: (path: string) => path.startsWith('/settings'),
  },
] as const;

interface SiteHeaderProps {
  children?: ReactNode;
  back?: boolean;
  bordered?: boolean;
  className?: string;
}

/**
 * Top bar on desktop; on phones the section links move to a bottom tab bar,
 * leaving the full width to the content.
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
          'sticky top-0 z-40 w-full pt-[env(safe-area-inset-top)] transition-colors duration-300',
          bordered ? 'border-b-0 bg-[var(--nb-bg-elevated)]' : 'bg-transparent',
          className,
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-[var(--nb-divider)]"
        />
        <div className="mx-auto flex h-[60px] w-full max-w-[1280px] items-center gap-2 px-4 sm:gap-3 sm:px-6">
          <div className="flex shrink-0 items-center">
            {back ? (
              <button
                type="button"
                onClick={goBack}
                aria-label={t('common.back')}
                className="-ml-2 grid h-9 w-9 place-items-center text-muted transition-colors hover:text-[var(--gold)]"
              >
                <ArrowLeft size={18} strokeWidth={1.6} aria-hidden="true" />
              </button>
            ) : (
              <Brand />
            )}
          </div>

          {children ? (
            <div className="flex min-w-0 flex-1 justify-center px-0.5 sm:px-4">{children}</div>
          ) : null}

          <nav aria-label={t('nav.label')} className="ml-auto hidden items-center gap-0.5 md:flex">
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
                  className={cn(
                    'grid h-9 w-9 place-items-center transition-colors duration-[var(--dur-instant)]',
                    active
                      ? 'nb-frame nb-frame-sm nb-frame--recessed text-[var(--gold)]'
                      : 'text-muted hover:text-[var(--gold)]',
                  )}
                >
                  <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={toggleThemeMode}
              aria-label={mode === 'dark' ? t('theme.toLight') : t('theme.toDark')}
              title={mode === 'dark' ? t('theme.toLight') : t('theme.toDark')}
              className="hidden h-9 w-9 place-items-center text-muted transition-colors duration-[var(--dur-instant)] hover:text-[var(--gold)] sm:grid"
            >
              {mode === 'dark' ? (
                <Sun size={16} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Moon size={16} strokeWidth={1.5} aria-hidden="true" />
              )}
            </button>
            <LanguageMenu />
          </div>
        </div>
      </header>

      <nav
        aria-label={t('nav.label')}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--nb-divider)] bg-[var(--nb-bg-elevated)] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/30 to-transparent"
        />
        <div className="mx-auto flex max-w-md items-stretch justify-between px-3">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.match(location.pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label={t(item.labelKey)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors duration-[var(--dur-instant)]',
                  active ? 'text-[var(--gold)]' : 'text-muted hover:text-fg',
                )}
              >
                <span className="grid h-6 w-6 place-items-center">
                  <Icon size={16} strokeWidth={1.6} aria-hidden="true" />
                </span>
                <span className="max-w-full truncate">{t(item.shortKey)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
