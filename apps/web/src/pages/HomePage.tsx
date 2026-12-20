import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { Arch } from '@/components/Arch';
import { GirihPattern } from '@/components/GirihPattern';
import { StarDivider } from '@/components/Ornament';
import { SearchBar } from '@/components/SearchBar';
import { SiteHeader } from '@/components/SiteHeader';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { searchTarget } from '@/lib/links';
import { upcomingToday, useDaySummary, useTasks } from '@/lib/tasks';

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

      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[44%] h-[32rem] w-[46rem] max-w-[120vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,var(--lapis),transparent_68%)] opacity-[0.18] blur-3xl"
      />

      <main className="relative flex flex-1 flex-col items-center justify-center px-5 pb-16 pt-4 sm:px-8 sm:pb-20">
        <div className="animate-rise relative flex w-full max-w-[700px] flex-col items-center">
          <Arch
            className="absolute left-1/2 top-1/2 h-[min(90vh,720px)] w-[min(92vw,540px)] -translate-x-1/2 -translate-y-1/2 text-gold/40"
            strokeWidth={1.1}
          />

          <p
            dir="rtl"
            lang="ar"
            className="arabic-mark relative z-10 text-[20px] text-gold/90 sm:text-[23px]"
          >
            محراب
          </p>

          <StarDivider className="relative z-10 mt-4 w-full max-w-[280px]" starSize={5} />

          <h1 className="wordmark relative z-10 mt-5 text-fg sm:mt-6">murakebe</h1>

          <p className="tagline relative z-10 mt-5 text-center sm:mt-6">{t('app.tagline')}</p>

          <div className="relative z-10 mt-10 w-full sm:mt-12">
            <SearchBar
              onSubmit={search}
              autoFocus={canAutoFocus}
              placeholder={t('search.placeholderLink')}
            />
          </div>

          <div className="relative z-10 mt-7 flex w-full flex-col items-center gap-3">
            <p className="eyebrow text-[9px] text-faint/80">{t('home.suggestionEyebrow')}</p>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 sm:gap-x-7">
              {suggestions.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => search(chip)}
                  className="group flex items-center gap-2 text-[12.5px] text-muted transition-colors duration-200 hover:text-fg"
                >
                  <StarMark
                    size={6}
                    className="text-gold/60 transition-colors duration-200 group-hover:text-gold"
                  />
                  <span className="max-w-[13rem] truncate">{chip}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/tasks')}
            className="plaque relative z-10 mt-9 flex w-full max-w-[440px] items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:border-gold/40"
          >
            <span className="medallion grid h-9 w-9 shrink-0 place-items-center">
              <span className="grid h-full w-full place-items-center rounded-full bg-gold/10 text-gold">
                <StarMark size={6} />
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-faint">
                {t('tasks.todayCard')}
              </span>
              <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                {summary.remaining > 0
                  ? t('tasks.summary', { count: summary.remaining })
                  : tasks.tasks.length > 0
                    ? t('tasks.allDone')
                    : t('tasks.todayCardEmpty')}
              </span>
            </span>
            {upcoming[0] ? (
              <span className="hidden max-w-[190px] shrink-0 items-center gap-1.5 truncate text-[11.5px] text-gold/85 sm:flex">
                <span className="tabular-nums text-gold/70">{upcoming[0].time}</span>
                {upcoming[0].title}
              </span>
            ) : summary.today[0] ? (
              <span className="hidden max-w-[180px] truncate text-[11.5px] text-fg/85 sm:block">
                {summary.today[0].title}
              </span>
            ) : null}
          </button>
        </div>
      </main>

      <footer className="relative z-10 flex flex-col items-center gap-3.5 pb-7 sm:pb-9">
        <StarDivider className="w-40" starSize={4} />
        <div className="flex items-center justify-center gap-3 text-[9px] font-medium uppercase tracking-[0.26em] text-faint/85">
          <span>{t('home.footerLocal')}</span>
          <StarMark size={5} className="text-gold/50" />
          <span>{t('home.footerFeed')}</span>
          <StarMark size={5} className="text-gold/50" />
          <span>{t('home.footerNoise')}</span>
        </div>
      </footer>
    </div>
  );
}
