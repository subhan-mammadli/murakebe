import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { GirihPattern } from '@/components/GirihPattern';
import { Chamfer, MurakebeOctagonMark, Octagon } from '@/components/nisbet';
import { SearchBar } from '@/components/SearchBar';
import { SiteHeader } from '@/components/SiteHeader';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { searchTarget } from '@/lib/links';
import { upcomingToday, useDaySummary, useTasks } from '@/lib/tasks';

/**
 * Home: one focal point on a quiet ink field — the octagon mark, the search,
 * and nothing else competing for attention. Structure is NISBET: a double
 * hairline panel, chamfered chips, tabular numbers.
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

      <main className="relative flex flex-1 flex-col items-center justify-center px-4 pb-16 pt-6 sm:px-8 sm:pb-20">
        <div className="w-full max-w-[720px]">
          <Chamfer
            c={14}
            double
            line="var(--nb-hairline)"
            surface="var(--nb-bg-elevated)"
            innerClassName="px-6 py-10 sm:px-12 sm:py-14"
          >
            <div className="flex flex-col items-center text-center">
              <p className="nisbet-overline" style={{ margin: 0 }}>
                {'01 / MİHRAP'}
              </p>

              <Octagon
                size={72}
                fill="var(--nb-bg-recessed)"
                stroke="var(--nb-altin)"
                style={{ marginTop: 28 }}
              >
                <MurakebeOctagonMark size={40} />
              </Octagon>

              <h1
                style={{
                  margin: '24px 0 0',
                  fontFamily: 'var(--nb-font-sans)',
                  fontSize: 'clamp(40px, 7vw, 52px)',
                  fontWeight: 600,
                  letterSpacing: '-0.02em',
                  lineHeight: 1.1,
                  color: 'var(--nb-text-primary)',
                }}
              >
                MURAKEBE
              </h1>

              <p
                lang="ar"
                dir="rtl"
                className="nisbet-arabic-ui"
                style={{
                  margin: '10px 0 0',
                  fontSize: 22,
                  color: 'var(--nb-altin)',
                }}
              >
                مراقبة
              </p>

              <p
                className="nisbet-mono"
                style={{
                  margin: '14px 0 0',
                  fontSize: 10,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  color: 'var(--nb-text-secondary)',
                }}
              >
                {t('app.tagline')}
              </p>

              <div style={{ marginTop: 32, width: '100%' }}>
                <SearchBar
                  onSubmit={search}
                  autoFocus={canAutoFocus}
                  placeholder={t('search.placeholderLink')}
                />
              </div>

              <div
                style={{
                  marginTop: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <p className="eyebrow" style={{ margin: 0 }}>
                  {t('home.suggestionEyebrow')}
                </p>
                <div
                  style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}
                >
                  {suggestions.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => search(chip)}
                      className="nisbet-chip"
                      style={{ maxWidth: '13rem' }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{chip}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate('/tasks')}
                className="nisbet-card nisbet-card--framed"
                style={{
                  marginTop: 32,
                  width: '100%',
                  maxWidth: 460,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '14px 16px',
                  textAlign: 'start',
                  cursor: 'pointer',
                }}
              >
                <Octagon size={36} fill="var(--nb-bg-recessed)" stroke="var(--nb-hairline)">
                  <span className="nisbet-status-dot nisbet-status-dot--gold" />
                </Octagon>
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span className="nisbet-overline">{t('tasks.todayCard')}</span>
                  <span
                    style={{
                      display: 'block',
                      marginTop: 3,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontSize: 13,
                      color: 'var(--nb-text-secondary)',
                    }}
                  >
                    {summary.remaining > 0
                      ? t('tasks.summary', { count: summary.remaining })
                      : tasks.tasks.length > 0
                        ? t('tasks.allDone')
                        : t('tasks.todayCardEmpty')}
                  </span>
                </span>
                {upcoming[0] ? (
                  <span
                    className="nisbet-nums"
                    style={{
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 11,
                      color: 'var(--nb-turkuaz)',
                    }}
                  >
                    <span>{upcoming[0].time}</span>
                    <span
                      style={{
                        maxWidth: 150,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {upcoming[0].title}
                    </span>
                  </span>
                ) : summary.today[0] ? (
                  <span
                    style={{
                      flexShrink: 0,
                      maxWidth: 160,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontSize: 12,
                      color: 'var(--nb-text-primary)',
                    }}
                  >
                    {summary.today[0].title}
                  </span>
                ) : null}
              </button>
            </div>
          </Chamfer>
        </div>
      </main>

      <footer className="relative z-10 flex flex-col items-center gap-3 pb-7 sm:pb-9">
        <div style={{ height: 1, width: 160, background: 'var(--nb-divider)' }} />
        <div
          className="nisbet-mono"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            fontSize: 9,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            color: 'var(--nb-text-secondary)',
          }}
        >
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
