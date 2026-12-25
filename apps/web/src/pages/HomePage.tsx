import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { GirihPattern } from '@/components/GirihPattern';
import { Chamfer, MurakebeLineMark, OctagonGauge } from '@/components/nisbet';
import { SearchBar } from '@/components/SearchBar';
import { SiteHeader } from '@/components/SiteHeader';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useHistory } from '@/lib/history';
import { searchTarget } from '@/lib/links';
import { useNotes } from '@/lib/notes';
import { upcomingToday, useDaySummary, useTasks } from '@/lib/tasks';
import { useWordReview, useWords } from '@/lib/words';

const ARABIC_SCRIPT = /[\u0600-\u06FF]/;

/**
 * Home: a single centred courtyard (mark, slogan, search) over a three-bay
 * revak (Bugün, Notlar, Sözlük). Every line carries weight, filters light or
 * carries information; the rest is removed. The dome filigree behind the
 * courtyard is frameless decoration at 4 percent and never interactive.
 */
export function HomePage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const summary = useDaySummary();
  const tasks = useTasks();
  const upcoming = upcomingToday(summary.today);
  const history = useHistory();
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
  const latestWord = words[0] ?? null;
  const latestWordArabic = latestWord
    ? ARABIC_SCRIPT.test(latestWord.term) || ARABIC_SCRIPT.test(latestWord.meaning)
    : false;

  const unfinished = history.find(
    (entry) =>
      entry.positionSeconds >= 10 &&
      (entry.durationSeconds == null || entry.positionSeconds < entry.durationSeconds - 15),
  );
  const unfinishedPercent =
    unfinished?.durationSeconds && unfinished.durationSeconds > 0
      ? Math.min(100, Math.round((unfinished.positionSeconds / unfinished.durationSeconds) * 100))
      : null;

  const isTr = i18n.language.startsWith('tr');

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
          padding: '48px 0 64px',
        }}
      >
        <div style={{ position: 'relative' }}>
          <DomeFiligree />

          <div
            style={{
              position: 'relative',
              zIndex: 1,
              maxWidth: 720,
              marginInline: 'auto',
              textAlign: 'center',
            }}
          >
            <p className="nisbet-overline" style={{ margin: 0 }}>
              {isTr ? 'MURAKEBE // YEREL ÖNCELİKLİ' : 'MURAKEBE // LOCAL FIRST'}
            </p>

            <div
              style={{
                marginTop: 28,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <MurakebeLineMark size={84} />
              <h1
                style={{
                  margin: '18px 0 0',
                  fontFamily: "'Plus Jakarta Sans Variable', var(--nb-font-sans)",
                  fontSize: 'clamp(52px, 10vw, 88px)',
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
                className="gold-text nisbet-arabic-ui"
                style={{ margin: '8px 0 0', fontSize: 24 }}
              >
                مراقبة
              </p>
            </div>

            <p
              style={{
                margin: '24px 0 0',
                fontFamily: "'Plus Jakarta Sans Variable', var(--nb-font-sans)",
                fontSize: 'clamp(22px, 3.6vw, 30px)',
                fontWeight: 600,
                letterSpacing: '-0.02em',
                lineHeight: 1.25,
                color: 'var(--nb-text-primary)',
              }}
            >
              {t('app.tagline')}{' '}
              <span className="accent-text">
                {isTr ? 'Gürültüsüz.' : 'Without the noise.'}
              </span>
            </p>

            <div style={{ marginTop: 32 }}>
              <SearchBar
                onSubmit={search}
                autoFocus={canAutoFocus}
                placeholder={t('search.placeholderLink')}
              />
            </div>

            <div
              style={{
                marginTop: 16,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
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

            {unfinished ? (
              <Link
                to={`/watch/${unfinished.id}`}
                style={{
                  display: 'block',
                  marginTop: 24,
                  textAlign: 'start',
                  textDecoration: 'none',
                }}
              >
                <Chamfer
                  c={10}
                  line="var(--nb-hairline-slate)"
                  surface="var(--nb-bg-elevated)"
                  innerClassName="px-4 py-3"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                    <span
                      style={{
                        width: 96,
                        aspectRatio: '16 / 9',
                        flexShrink: 0,
                        overflow: 'hidden',
                        background: 'var(--nb-bg-recessed)',
                        clipPath:
                          'polygon(4px 0, calc(100% - 4px) 0, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 0 calc(100% - 4px), 0 4px)',
                      }}
                    >
                      {unfinished.thumbnail ? (
                        <img
                          src={unfinished.thumbnail}
                          alt=""
                          loading="lazy"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : null}
                    </span>
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span
                        className="accent-text nisbet-overline"
                        style={{ display: 'block' }}
                      >
                        {isTr ? 'KALDIĞIN YERDEN' : 'CONTINUE'}
                      </span>
                      <span
                        style={{
                          display: 'block',
                          marginTop: 4,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontSize: 14,
                          fontWeight: 600,
                          color: 'var(--nb-text-primary)',
                        }}
                      >
                        {unfinished.title}
                      </span>
                      {unfinishedPercent != null ? (
                        <span
                          className="nisbet-progress"
                          style={
                            {
                              display: 'block',
                              marginTop: 10,
                              '--nb-progress': `${unfinishedPercent}%`,
                            } as React.CSSProperties
                          }
                        >
                          <span />
                        </span>
                      ) : null}
                    </span>
                    <span
                      className="nisbet-media-play"
                      aria-hidden="true"
                      style={{ width: 40, height: 40, flexShrink: 0 }}
                    >
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                  </div>
                </Chamfer>
              </Link>
            ) : null}
          </div>
        </div>

        <div className="home-revak" style={{ display: 'grid', gap: 24, marginTop: 64 }}>
          <style>{`
.home-revak { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) { .home-revak { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
`}</style>

          <Chamfer
            c={14}
            double
            line="var(--nb-hairline)"
            surface="var(--nb-bg-elevated)"
            style={{ height: '100%' }}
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: 20 }}>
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
                style={{ marginTop: 'auto', paddingTop: 8, alignSelf: 'flex-start' }}
              >
                <span>{t('tasks.nav')}</span>
              </button>
            </div>
          </Chamfer>

          <Chamfer
            c={14}
            double
            line="var(--nb-hairline)"
            surface="var(--nb-bg-elevated)"
            style={{ height: '100%' }}
            innerClassName="px-5 py-5"
          >
            <div style={{ display: 'flex', height: '100%', flexDirection: 'column' }}>
              <p className="nisbet-overline" style={{ margin: '0 0 16px' }}>
                {`02 / ${t('notes.nav').toUpperCase()}`}
              </p>
              {latestNote ? (
                <>
                  <p
                    style={{
                      margin: 0,
                      fontSize: 15,
                      lineHeight: 1.6,
                      color: 'var(--nb-text-primary)',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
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
                      margin: '10px 0 0',
                      fontSize: 10,
                      letterSpacing: '0.14em',
                      color: 'var(--nb-text-secondary)',
                    }}
                  >
                    {latestNote.date}
                  </p>
                </>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--nb-text-secondary)' }}>
                  {t('notes.pastEmpty')}
                </p>
              )}
              <Link
                to="/notes"
                className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
                style={{ marginTop: 'auto', paddingTop: 8, alignSelf: 'flex-start' }}
              >
                <span>{t('notes.nav')}</span>
              </Link>
            </div>
          </Chamfer>

          <Chamfer
            c={14}
            double
            line="var(--nb-hairline)"
            surface="var(--nb-bg-elevated)"
            style={{ height: '100%' }}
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
              {latestWord ? (
                <>
                  {latestWordArabic ? (
                    <p
                      lang="ar"
                      dir="rtl"
                      className="nisbet-arabic-reading"
                      style={{
                        margin: 0,
                        fontSize: 22,
                        color: 'var(--nb-text-primary)',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {latestWord.term}
                    </p>
                  ) : (
                    <p
                      style={{
                        margin: 0,
                        fontFamily: "'Plus Jakarta Sans Variable', var(--nb-font-sans)",
                        fontSize: 22,
                        fontWeight: 700,
                        letterSpacing: '-0.02em',
                        color: 'var(--nb-text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {latestWord.term}
                    </p>
                  )}
                  <p
                    style={{
                      margin: '8px 0 0',
                      fontSize: 13,
                      lineHeight: 1.55,
                      color: 'var(--nb-text-secondary)',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {latestWord.meaning}
                  </p>
                </>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--nb-text-secondary)' }}>
                  {t('words.empty')}
                </p>
              )}
              <Link
                to="/words"
                className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
                style={{ marginTop: 'auto', paddingTop: 8, alignSelf: 'flex-start' }}
              >
                <span>{t('words.nav')}</span>
              </Link>
            </div>
          </Chamfer>
        </div>
      </main>
    </div>
  );
}

/**
 * Dome filigree behind the courtyard: concentric octagons and rotated squares
 * at 4 percent, frameless and inert. It never carries a label.
 */
function DomeFiligree() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 400 400"
      preserveAspectRatio="xMidYMid meet"
      style={{
        position: 'absolute',
        insetInlineStart: '50%',
        top: '-4%',
        width: 'min(680px, 130%)',
        aspectRatio: '1 / 1',
        transform: 'translateX(-50%)',
        opacity: 0.04,
        pointerEvents: 'none',
        zIndex: 0,
      }}
    >
      <g fill="none" stroke="var(--nb-altin)" strokeWidth="1">
        <polygon points="121,10 279,10 390,121 390,279 279,390 121,390 10,279 10,121" />
        <polygon points="138,50 262,50 350,138 350,262 262,350 138,350 50,262 50,138" />
        <polygon points="200,30 370,200 200,370 30,200" />
        <polygon points="65,65 335,65 335,335 65,335" />
        <g transform="translate(100 100) scale(2.0833)">
          <path d="M48,3 L55.65,29.52 L79.82,16.18 L66.48,40.35 L93,48 L66.48,55.65 L79.82,79.82 L55.65,66.48 L48,93 L40.35,66.48 L16.18,79.82 L29.52,55.65 L3,48 L29.52,40.35 L16.18,16.18 L40.35,29.52 Z" />
        </g>
      </g>
    </svg>
  );
}
