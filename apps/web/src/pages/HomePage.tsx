import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { MARK_PATHS } from '@/components/MurakebeMark';
import { GirihPattern } from '@/components/GirihPattern';
import { ChamferFrame, Octagon } from '@/components/nisbet';
import { SearchBar } from '@/components/SearchBar';
import { SiteHeader } from '@/components/SiteHeader';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { searchTarget } from '@/lib/links';
import { upcomingToday, useDaySummary, useTasks } from '@/lib/tasks';

/**
 * Home: one focal point (the mark and the search), a quiet ink field, and the
 * NISBET structure instead of arches or ornaments. Everything is chamfered,
 * the only circle is the status dot.
 */
export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const summary = useDaySummary();
  const tasks = useTasks();
  const upcoming = upcomingToday(summary.today);
  const [canAutoFocus] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches,
  );

  useDocumentTitle(t('app.title'));

  const suggestions = [t('home.suggestion1'), t('home.suggestion2'), t('home.suggestion3')];

  const search = (query: string) => {
    navigate(searchTarget(query));
  };

  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      <GirihPattern />
      <SiteHeader bordered={false} />

      <main className="relative flex flex-1 flex-col items-center justify-center px-5 pb-16 pt-6 sm:px-8 sm:pb-20">
        <div className="animate-rise w-full max-w-[720px]">
          <ChamferFrame
            c={14}
            double
            line="var(--nb-hairline)"
            surface="var(--nb-bg-elevated)"
            innerClassName="px-6 py-10 sm:px-12 sm:py-14"
          >
            <div className="flex flex-col items-center text-center">
              <span className="nb-overline">01 / MİHRAP</span>

              <Octagon
                size={64}
                fill="var(--nb-bg-recessed)"
                stroke="var(--nb-altin)"
                className="mt-7"
              >
                <svg viewBox="0 0 96 96" width={34} height={34} aria-hidden="true">
                  <path d={MARK_PATHS.COMPACT} fill="var(--nb-altin)" strokeLinejoin="round" />
                  <path d={MARK_PATHS.PLAY} fill="var(--nb-turkuaz)" />
                </svg>
              </Octagon>

              <h1 className="wordmark mt-6 text-fg">MURAKEBE</h1>

              <p
                lang="ar"
                dir="rtl"
                className="arabic-mark mt-3 text-[22px] text-[var(--nb-gold-text)]"
              >
                مراقبة
              </p>

              <p className="tagline mt-4">{t('app.tagline')}</p>

              <div className="mt-8 w-full">
                <SearchBar
                  onSubmit={search}
                  autoFocus={canAutoFocus}
                  placeholder={t('search.placeholderLink')}
                />
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                {suggestions.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => search(chip)}
                    className="nb-frame nb-frame-xs nb-frame--recessed px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-fg transition-colors hover:text-[var(--gold)]"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => navigate('/tasks')}
                className="nb-frame nb-frame-sm nb-frame--card mt-8 flex w-full max-w-[460px] items-center gap-3 px-4 py-3 text-left transition-colors hover:[--nb-frame-fill:var(--nb-bg-recessed)]"
              >
                <Octagon size={32} fill="var(--nb-bg-recessed)" stroke="var(--nb-hairline)">
                  <span className="nisbet-status-dot nisbet-status-dot--gold" />
                </Octagon>
                <span className="min-w-0 flex-1">
                  <span className="nb-overline nb-overline--accent block text-[9px]">
                    {t('tasks.todayCard')}
                  </span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-fg-soft">
                    {summary.remaining > 0
                      ? t('tasks.summary', { count: summary.remaining })
                      : tasks.tasks.length > 0
                        ? t('tasks.allDone')
                        : t('tasks.todayCardEmpty')}
                  </span>
                </span>
                {upcoming[0] ? (
                  <span className="hidden max-w-[190px] shrink-0 items-center gap-1.5 truncate font-mono text-[10.5px] text-[var(--gold)] sm:flex">
                    <span className="tabular-nums">{upcoming[0].time}</span>
                    {upcoming[0].title}
                  </span>
                ) : summary.today[0] ? (
                  <span className="hidden max-w-[180px] truncate text-[11.5px] text-fg/85 sm:block">
                    {summary.today[0].title}
                  </span>
                ) : null}
              </button>
            </div>
          </ChamferFrame>
        </div>
      </main>

      <footer className="relative z-10 flex flex-col items-center gap-3.5 pb-7 sm:pb-9">
        <div className="h-px w-40 bg-[var(--nb-divider)]" />
        <div className="flex items-center justify-center gap-3 font-mono text-[9px] uppercase tracking-[0.26em] text-faint">
          <span>{t('home.footerLocal')}</span>
          <span className="nisbet-status-dot nisbet-status-dot--muted" />
          <span>{t('home.footerFeed')}</span>
          <span className="nisbet-status-dot nisbet-status-dot--muted" />
          <span>{t('home.footerNoise')}</span>
        </div>
      </footer>
    </div>
  );
}
