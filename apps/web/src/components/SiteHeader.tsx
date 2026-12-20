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
import { MurakebeMark } from '@/components/MurakebeMark';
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
      <MurakebeMark
        variant="compact"
        size={18}
        className="transition-transform duration-700 group-hover:rotate-45"
      />
      <span className="font-serif text-[21px] font-medium leading-none tracking-[-0.025em] text-fg">
        murakebe{kids ? <span className="text-gold"> kids</span> : null}
      </span>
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
          bordered
            ? 'border-b border-line bg-bg/80 backdrop-blur-xl supports-[backdrop-filter]:bg-bg/65'
            : 'bg-transparent',
          className,
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold/30 to-transparent"
        />
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
          <div className="flex shrink-0 items-center">
            {back ? (
              <button
                type="button"
                onClick={goBack}
                aria-label={t('common.back')}
                className="-ml-2 grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-fg"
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
                    'grid h-9 w-9 place-items-center rounded-full border border-transparent transition-colors duration-200',
                    active
                      ? 'border-gold/35 bg-gold/10 text-gold-bright'
                      : 'text-muted hover:border-line hover:bg-surface/70 hover:text-gold',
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
              className="hidden h-9 w-9 place-items-center rounded-full border border-transparent text-muted transition-colors duration-200 hover:border-line hover:bg-surface/70 hover:text-gold sm:grid"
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
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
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
                  'flex flex-1 flex-col items-center gap-1 py-2 text-[9px] font-medium tracking-wide transition-colors',
                  active ? 'text-gold-bright' : 'text-faint hover:text-fg',
                )}
              >
                <span
                  className={cn(
                    'grid h-8 w-8 place-items-center rounded-full border transition-colors',
                    active ? 'border-gold/40 bg-gold/10' : 'border-transparent',
                  )}
                >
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
