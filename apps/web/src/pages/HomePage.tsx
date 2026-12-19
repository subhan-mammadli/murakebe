import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { Arch } from '@/components/Arch';
import { GirihPattern } from '@/components/GirihPattern';
import { SearchBar } from '@/components/SearchBar';
import { SiteHeader } from '@/components/SiteHeader';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { searchTarget } from '@/lib/links';
import { useDaySummary, useTasks } from '@/lib/tasks';

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const summary = useDaySummary();
  const tasks = useTasks();
  const [canAutoFocus] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches,
  );

  useDocumentTitle(t('app.title'));

  const suggestions = [t('home.suggestion1'), t('home.suggestion2'), t('home.suggestion3')];

  const search = (query: string) => {
    navigate(searchTarget(query));
  };

  return (
    <div className="relative flex min-h-svh flex-col">
      <GirihPattern />
      <SiteHeader bordered={false} />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[46%] h-[30rem] w-[42rem] max-w-[120vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,var(--lapis),transparent_68%)] opacity-[0.16] blur-3xl"
      />

      <main className="relative flex flex-1 flex-col items-center justify-center px-5 pb-16 pt-4 sm:px-8 sm:pb-20">
        <div className="animate-rise relative flex w-full max-w-[680px] flex-col items-center">
          <Arch
            className="absolute left-1/2 top-1/2 h-[min(84vh,650px)] w-[min(88vw,480px)] -translate-x-1/2 -translate-y-1/2 text-gold/35"
            strokeWidth={1.1}
          />

          <p
            dir="rtl"
            lang="ar"
            className="arabic-mark relative z-10 text-[20px] text-gold/85 sm:text-[23px]"
          >
            محراب
          </p>

          <h1 className="wordmark relative z-10 mt-3 text-fg sm:mt-4">murakebe</h1>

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

          {tasks.tasks.length > 0 || tasks.routines.length > 0 ? (
            <button
              type="button"
              onClick={() => navigate('/tasks')}
              className="relative z-10 mt-8 flex w-full max-w-[420px] items-center gap-3 rounded-[14px] border border-line bg-surface/40 px-4 py-3 text-left backdrop-blur-sm transition-colors hover:border-gold/35 hover:bg-surface/60"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-gold/25 bg-gold/10 text-gold">
                <StarMark size={6} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
                  {t('tasks.todayCard')}
                </span>
                <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                  {summary.remaining > 0
                    ? t('tasks.summary', { count: summary.remaining })
                    : t('tasks.allDone')}
                </span>
              </span>
              {summary.today[0] ? (
                <span className="hidden max-w-[180px] truncate text-[11.5px] text-fg/85 sm:block">
                  {summary.today[0].title}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>
      </main>

      <footer className="relative z-10 flex items-center justify-center gap-3 pb-7 text-[9px] font-medium uppercase tracking-[0.26em] text-faint/85 sm:pb-9">
        <span>{t('home.footerLocal')}</span>
        <StarMark size={5} className="text-gold/50" />
        <span>{t('home.footerFeed')}</span>
        <StarMark size={5} className="text-gold/50" />
        <span>{t('home.footerNoise')}</span>
      </footer>
    </div>
  );
}
