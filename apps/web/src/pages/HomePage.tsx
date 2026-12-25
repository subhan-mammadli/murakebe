import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { GirihPattern } from '@/components/GirihPattern';
import { Chamfer, MurakebeLineMark, OctagonGauge } from '@/components/nisbet';
import { SearchBar } from '@/components/SearchBar';
import { SiteHeader } from '@/components/SiteHeader';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { searchTarget } from '@/lib/links';
import { useNotes } from '@/lib/notes';
import { upcomingToday, useDaySummary, useTasks } from '@/lib/tasks';
import { useWordReview, useWords } from '@/lib/words';

/**
 * Home, reference layout: an asymmetric hero (wordmark lockup + search on the
 * left, girih geometry art on the right) over a row of three content panels —
 * Bugün, Maneviyat (Aharî paper panel), Son izlenenler. One focal point, the
 * rest is supporting structure.
 */
export function HomePage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const summary = useDaySummary();
  const tasks = useTasks();
  const upcoming = upcomingToday(summary.today);
  const notes = useNotes();
  const words = useWords();
  const reviewWords = useWordReview();
  const [canAutoFocus] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches,
  );

  useDocumentTitle(t('app.title'));

  const suggestions = [t('home.suggestion1'), t('home.suggestion2'), t('home.suggestion3')];

  const search = (query: string) => {
    navigate(searchTarget(query));
  };

  const todayTotal = summary.today.length + summary.carried.length + summary.done.length;
  const todayPercent = todayTotal > 0 ? Math.round((summary.done.length / todayTotal) * 100) : 0;

  const latestNote = notes.length > 0 ? notes[notes.length - 1] : null;
  const recentWords = words.slice(0, 3);

  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      <GirihPattern />
      <SiteHeader bordered={false} />

      <main
        style={{
          position: 'relative',
          width: 'min(1280px, 100% - 32px)',
          marginInline: 'auto',
          flex: 1,
          padding: '40px 0 64px',
        }}
      >
        <div
          className="home-hero"
          style={{
            display: 'grid',
            gap: 40,
            alignItems: 'center',
          }}
        >
          <style>{`
@media (min-width: 1024px) { .home-hero { grid-template-columns: 1.05fr 0.95fr; } }
@keyframes sebeke-spin { to { transform: rotate(360deg); } }
.sebeke-spin { animation: sebeke-spin 90s linear infinite; transform-origin: 200px 200px; }
.sebeke-spin-rev { animation: sebeke-spin 140s linear infinite reverse; transform-origin: 200px 200px; }
@media (prefers-reduced-motion: reduce) { .sebeke-spin, .sebeke-spin-rev { animation: none; } }
`}</style>

          <div style={{ minWidth: 0 }}>
            <p className="nisbet-overline" style={{ margin: 0 }}>
              {'MURAKEBE // YEREL ÖNCELİKLİ İSTEMCİ'}
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: 20 }}>
              <MurakebeLineMark size={84} />
              <div style={{ minWidth: 0 }}>
                <h1
                  style={{
                    margin: 0,
                    fontFamily: "'Plus Jakarta Sans Variable', var(--nb-font-sans)",
                    fontSize: 'clamp(48px, 8vw, 84px)',
                    fontWeight: 800,
                    letterSpacing: '-0.04em',
                    lineHeight: 0.95,
                    color: 'var(--nb-text-primary)',
                  }}
                >
                  murakebe
                </h1>
                <p
                  lang="ar"
                  dir="rtl"
                  className="nisbet-arabic-ui"
                  style={{
                    margin: '6px 0 0',
                    fontSize: 24,
                    color: 'var(--nb-altin)',
                    textAlign: 'start',
                  }}
                >
                  مراقبة
                </p>
              </div>
            </div>

            <p
              style={{
                margin: '28px 0 0',
                fontFamily: "'Plus Jakarta Sans Variable', var(--nb-font-sans)",
                fontSize: 'clamp(26px, 4vw, 40px)',
                fontWeight: 600,
                letterSpacing: '-0.02em',
                lineHeight: 1.15,
                color: 'var(--nb-text-primary)',
                maxWidth: '16ch',
              }}
            >
              {t('app.tagline')}{' '}
              <span style={{ color: 'var(--nb-turkuaz)' }}>
                {i18n.language.startsWith('tr') ? 'Gürültüsüz.' : 'Without the noise.'}
              </span>
            </p>

            <p
              style={{
                margin: '16px 0 0',
                maxWidth: '54ch',
                fontSize: 15,
                lineHeight: 1.65,
                color: 'var(--nb-text-secondary)',
              }}
            >
              {t('app.description')}
            </p>

            <div style={{ marginTop: 28, maxWidth: 560 }}>
              <SearchBar
                onSubmit={search}
                autoFocus={canAutoFocus}
                placeholder={t('search.placeholderLink')}
              />
            </div>

            <div
              style={{
                marginTop: 18,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span className="eyebrow" style={{ marginInlineEnd: 4 }}>
                {t('home.suggestionEyebrow')}
              </span>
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

          <HeroGeometry />
        </div>

        <div
          style={{
            display: 'grid',
            gap: 24,
            marginTop: 56,
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
          }}
        >
          <Chamfer
            c={14}
            line="var(--nb-hairline)"
            surface="var(--nb-bg-elevated)"
            innerClassName="px-5 py-5"
          >
            <div style={{ display: 'flex', height: '100%', flexDirection: 'column' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <p className="nisbet-overline" style={{ margin: 0 }}>
                  {`01 / ${t('tasks.todayCard').toUpperCase()}`}
                </p>
                <span className="nisbet-status-dot" aria-hidden="true" />
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 20,
                  marginTop: 20,
                  flex: 1,
                }}
              >
                <OctagonGauge
                  size={96}
                  value={todayPercent}
                  label={`%${todayPercent}`}
                  caption={t('tasks.todayCard').toUpperCase()}
                />
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 15, color: 'var(--nb-text-primary)' }}>
                    {summary.remaining > 0
                      ? t('tasks.summary', { count: summary.remaining })
                      : tasks.tasks.length > 0
                        ? t('tasks.allDone')
                        : t('tasks.todayCardEmpty')}
                  </p>
                  <p
                    className="nisbet-nums"
                    style={{
                      margin: '8px 0 0',
                      fontSize: 12,
                      color: 'var(--nb-text-secondary)',
                    }}
                  >
                    {upcoming[0]
                      ? `${upcoming[0].time} · ${upcoming[0].title}`
                      : summary.today[0]
                        ? summary.today[0].title
                        : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/tasks')}
                className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
                style={{ marginTop: 20, alignSelf: 'flex-start' }}
              >
                {t('tasks.nav')}
              </button>
            </div>
          </Chamfer>

          <section
            aria-label={t('notes.title')}
            style={{
              position: 'relative',
              background: '#EFEBDB',
              color: '#090E17',
              clipPath:
                'polygon(14px 0, calc(100% - 14px) 0, 100% 14px, 100% calc(100% - 14px), calc(100% - 14px) 100%, 14px 100%, 0 calc(100% - 14px), 0 14px)',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <p className="nisbet-overline" style={{ margin: 0, color: '#086055' }}>
                {`02 / ${t('notes.nav').toUpperCase()}`}
              </p>
              <span className="nisbet-badge nisbet-badge--gold">AHARÎ</span>
            </div>
            {latestNote ? (
              <>
                <p
                  style={{
                    margin: '16px 0 0',
                    fontSize: 15,
                    lineHeight: 1.6,
                    color: '#15294A',
                    display: '-webkit-box',
                    WebkitLineClamp: 4,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {latestNote.text}
                </p>
                <p
                  className="nisbet-mono nisbet-nums"
                  style={{
                    margin: '12px 0 0',
                    fontSize: 10,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: '#6E5727',
                  }}
                >
                  {latestNote.date}
                </p>
              </>
            ) : (
              <p style={{ marginTop: 16, fontSize: 14, color: '#4A5568' }}>
                {t('notes.pastEmpty')}
              </p>
            )}
            <Link
              to="/notes"
              className="nisbet-btn nisbet-btn--gold nisbet-btn--sm"
              style={{ marginTop: 20, alignSelf: 'flex-start' }}
            >
              <span>{t('notes.nav')}</span>
            </Link>
          </section>

          <Chamfer
            c={14}
            line="var(--nb-hairline)"
            surface="var(--nb-bg-elevated)"
            innerClassName="px-5 py-5"
          >
            <div style={{ display: 'flex', height: '100%', flexDirection: 'column' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                <p className="nisbet-overline" style={{ margin: 0 }}>
                  {`03 / ${t('words.eyebrow').toUpperCase()}`}
                </p>
                {reviewWords.length > 0 ? (
                  <span className="nisbet-badge nisbet-badge--accent nisbet-nums">
                    {`${t('words.reviewTitle')} ${reviewWords.length}`}
                  </span>
                ) : (
                  <span className="nisbet-status-dot nisbet-status-dot--gold" aria-hidden="true" />
                )}
              </div>
              {recentWords.length > 0 ? (
                <div style={{ display: 'grid' }}>
                  {recentWords.map((word, index) => (
                    <div
                      key={word.id}
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: 12,
                        padding: '10px 0',
                        borderTop: index === 0 ? 'none' : '1px solid var(--nb-divider)',
                        minWidth: 0,
                      }}
                    >
                      <span
                        className="nisbet-nums"
                        style={{
                          fontFamily: 'var(--nb-font-mono)',
                          fontSize: 10,
                          color: 'var(--nb-altin)',
                          flexShrink: 0,
                        }}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <span
                          style={{
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            fontSize: 14,
                            fontWeight: 600,
                            color: 'var(--nb-text-primary)',
                          }}
                        >
                          {word.term}
                        </span>
                        <span
                          style={{
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            fontSize: 12,
                            color: 'var(--nb-text-secondary)',
                          }}
                        >
                          {word.meaning}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--nb-text-secondary)' }}>
                  {t('words.empty')}
                </p>
              )}
              <Link
                to="/words"
                className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm"
                style={{ marginTop: 20, alignSelf: 'flex-start' }}
              >
                {t('words.nav')}
              </Link>
            </div>
          </Chamfer>
        </div>
      </main>
    </div>
  );
}

/** Girih geometry artwork: rosettes in gold and turquoise hairlines. */
function HeroGeometry() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'relative',
        minHeight: 320,
        height: '100%',
        overflow: 'hidden',
        background:
          'radial-gradient(70% 60% at 30% 20%, rgba(20,184,166,0.18), transparent 60%), radial-gradient(60% 50% at 80% 85%, rgba(197,168,98,0.16), transparent 60%), var(--nb-bg-elevated)',
        clipPath:
          'polygon(14px 0, calc(100% - 14px) 0, 100% 14px, 100% calc(100% - 14px), calc(100% - 14px) 100%, 14px 100%, 0 calc(100% - 14px), 0 14px)',
        boxShadow: 'inset 0 0 0 1px var(--nb-hairline)',
      }}
    >
      <svg
        viewBox="0 0 400 400"
        aria-hidden="true"
        focusable="false"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      >
        <g className="sebeke-spin" fill="none" stroke="var(--nb-altin)" strokeWidth="1">
          <circle cx="200" cy="200" r="196" opacity="0.35" />
          <circle cx="200" cy="200" r="140" opacity="0.55" />
          <circle cx="200" cy="200" r="88" opacity="0.75" />
          <path d="M200 4 L396 200 L200 396 L4 200 Z" opacity="0.5" />
          <path d="M200 60 L340 200 L200 340 L60 200 Z" opacity="0.65" />
          <rect x="102" y="102" width="196" height="196" opacity="0.6" />
          <rect x="144" y="144" width="112" height="112" opacity="0.75" />
          <path
            d="M200 104 L232 136 L296 136 L296 200 L264 264 L200 296 L136 264 L104 200 L136 136 Z"
            opacity="0.5"
          />
        </g>
        <g className="sebeke-spin-rev" fill="none" stroke="var(--nb-turkuaz)" strokeWidth="1">
          <path d="M200 88 L312 200 L200 312 L88 200 Z" opacity="0.85" />
          <path d="M200 140 L260 200 L200 260 L140 200 Z" opacity="0.9" />
          <path d="M200 168 L232 200 L200 232 L168 200 Z" opacity="0.9" />
          <path
            d="M200 200 L260 200 M200 200 L140 200 M200 200 L200 140 M200 200 L200 260"
            opacity="0.6"
          />
        </g>
        <g fill="none" stroke="var(--nb-altin)" strokeWidth="1" opacity="0.7">
          <path d="M60 60 l24 24 M340 60 l-24 24 M60 340 l24 -24 M340 340 l-24 -24" />
          <circle cx="60" cy="60" r="14" />
          <circle cx="340" cy="60" r="14" />
          <circle cx="60" cy="340" r="14" />
          <circle cx="340" cy="340" r="14" />
        </g>
      </svg>
      <span
        className="nisbet-badge nisbet-badge--gold"
        style={{ position: 'absolute', insetInlineStart: 16, bottom: 16 }}
      >
        {'ŞEBEKE // GIRIH'}
      </span>
      <span
        className="nisbet-badge nisbet-badge--accent nisbet-nums"
        style={{ position: 'absolute', insetInlineEnd: 16, top: 16 }}
      >
        {'120PX // %4'}
      </span>
    </div>
  );
}
