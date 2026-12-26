import { Check, Plus, X } from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { GirihPattern } from '@/components/GirihPattern';
import { Chamfer, MurakebeLogo, OctagonGauge } from '@/components/nisbet';
import { SearchBar } from '@/components/SearchBar';
import { SiteHeader } from '@/components/SiteHeader';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLanguage } from '@/i18n/useLanguage';
import { formatLongDate, localeFor } from '@/lib/format';
import { searchTarget } from '@/lib/links';
import { type Note, useNotes } from '@/lib/notes';
import { addTask, toggleTask, upcomingToday, useDaySummary } from '@/lib/tasks';
import { isEditableTarget } from '@/lib/utils';
import { isArabicText, useWordReview, useWords, type Word } from '@/lib/words';

/**
 * Home: a single centred courtyard (mark, slogan, search) over a three-bay
 * revak (Today, Notes, Words). Every line carries weight, filters light or
 * carries information; the rest is removed. The dome filigree behind the
 * courtyard is frameless decoration at 4-5 percent and never interactive.
 * Each revak card is clickable through its stretched CTA link; nested
 * controls (quick add, next done, review) sit above it.
 */
export function HomePage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = localeFor(language);
  const navigate = useNavigate();
  const summary = useDaySummary();
  const upcoming = upcomingToday(summary.today);
  const notes = useNotes();
  const words = useWords();
  const reviewWords = useWordReview();
  const [taskTitle, setTaskTitle] = useState('');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [isApple] = useState(
    () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform),
  );
  const [canAutoFocus] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches,
  );
  const taskInputId = useId();
  const taskInputRef = useRef<HTMLInputElement>(null);
  const shortcutsDialogRef = useRef<HTMLDialogElement>(null);
  const shortcutsTitleRef = useRef<HTMLHeadingElement>(null);

  useDocumentTitle(t('app.title'));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (event.key === '?' && !shortcutsOpen) {
        event.preventDefault();
        setShortcutsOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutsOpen]);

  useEffect(() => {
    const dialog = shortcutsDialogRef.current;
    if (!dialog) return;
    if (shortcutsOpen) {
      if (!dialog.open) dialog.showModal();
      shortcutsTitleRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [shortcutsOpen]);

  const suggestions = [t('home.suggestion1'), t('home.suggestion2'), t('home.suggestion3')];

  const search = (query: string) => {
    navigate(searchTarget(query));
  };

  const addQuickTask = (event: FormEvent) => {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title) return;
    addTask(title);
    setTaskTitle('');
    taskInputRef.current?.focus();
  };

  const todayTotal = summary.today.length + summary.carried.length + summary.done.length;
  const todayPercent = todayTotal > 0 ? Math.round((summary.done.length / todayTotal) * 100) : 0;
  const percentLabel = new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(todayPercent / 100);
  const todayMessage =
    summary.remaining > 0
      ? t('tasks.summary', { count: summary.remaining })
      : todayTotal > 0
        ? t('tasks.allDone')
        : t('tasks.todayCardEmpty');
  const nextTask = upcoming[0] ?? summary.today[0] ?? summary.carried[0] ?? null;

  const latestNote = notes.reduce<Note | null>(
    (latest, note) => (!latest || note.updatedAt >= latest.updatedAt ? note : latest),
    null,
  );
  const latestWord = words.reduce<Word | null>(
    (latest, word) => (!latest || word.addedAt >= latest.addedAt ? word : latest),
    null,
  );
  const termArabic = latestWord ? isArabicText(latestWord.term) : false;
  const meaningArabic = latestWord ? isArabicText(latestWord.meaning) : false;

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
          <HeroGirih />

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
              {t('home.overline')}
            </p>

            <div
              style={{
                marginTop: 28,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <MurakebeLogo size={80} />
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
              {t('app.tagline')} <span className="accent-text">{t('home.taglineAccent')}</span>
            </p>

            <div style={{ marginTop: 32 }}>
              <SearchBar
                hero
                onSubmit={search}
                autoFocus={canAutoFocus}
                placeholder={t('search.placeholderLink')}
              />
            </div>

            <fieldset className="home-suggestions" aria-label={t('home.suggestionEyebrow')}>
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
            </fieldset>
          </div>
        </div>

        <div className="home-revak">
          <Chamfer
            c={14}
            double
            line="var(--nb-home-card-line)"
            surface="var(--nb-bg-elevated)"
            className="home-card"
            style={{ height: '100%' }}
          >
            <Link to="/tasks" className="home-card-overlay" tabIndex={-1} aria-hidden="true" />
            <div className="home-card-content">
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
                <div style={{ flexShrink: 0 }}>
                  <OctagonGauge
                    size={96}
                    value={todayPercent}
                    label={percentLabel}
                    caption={t('tasks.todayCard').toUpperCase()}
                  />
                </div>
                <p
                  aria-live="polite"
                  aria-atomic="true"
                  style={{
                    margin: 0,
                    minWidth: 0,
                    fontSize: 15,
                    lineHeight: 1.45,
                    color: 'var(--nb-text-primary)',
                  }}
                >
                  {todayMessage}
                </p>
              </div>
              {nextTask ? (
                <div className="home-next">
                  <p className="nisbet-nums home-next-line" title={nextTask.title}>
                    {nextTask.time ? `${nextTask.time} · ${nextTask.title}` : nextTask.title}
                  </p>
                  <button
                    type="button"
                    onClick={() => toggleTask(nextTask.id, true)}
                    aria-label={t('home.markNextDoneAria', { title: nextTask.title })}
                    className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm home-next-done"
                  >
                    <Check size={13} strokeWidth={2} aria-hidden="true" />
                    {t('home.markNextDone')}
                  </button>
                </div>
              ) : null}
              <div className="home-today-footer">
                <form className="home-quick-add" onSubmit={addQuickTask}>
                  <label className="sr-only" htmlFor={taskInputId}>
                    {t('tasks.addPlaceholder')}
                  </label>
                  <span className="nisbet-input">
                    <input
                      ref={taskInputRef}
                      id={taskInputId}
                      value={taskTitle}
                      onChange={(event) => setTaskTitle(event.target.value)}
                      placeholder={t('tasks.addPlaceholder')}
                      maxLength={160}
                      autoComplete="off"
                    />
                  </span>
                  <button
                    type="submit"
                    disabled={!taskTitle.trim()}
                    className="nisbet-btn nisbet-btn--primary"
                  >
                    <Plus size={14} strokeWidth={2} aria-hidden="true" />
                    {t('tasks.add')}
                  </button>
                </form>
                <Link
                  to="/tasks"
                  className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm home-card-cta"
                >
                  <span>{t('tasks.nav')}</span>
                </Link>
              </div>
            </div>
          </Chamfer>

          <Chamfer
            c={14}
            double
            line="var(--nb-home-card-line)"
            surface="var(--nb-bg-elevated)"
            className="home-card"
            style={{ height: '100%' }}
          >
            <Link to="/notes" className="home-card-overlay" tabIndex={-1} aria-hidden="true" />
            <div className="home-card-content">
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
                  {`02 / ${t('notes.nav').toUpperCase()}`}
                </p>
                <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
              </div>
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
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {latestNote.text}
                  </p>
                  <p
                    className="nisbet-mono nisbet-nums"
                    style={{
                      margin: '10px 0 0',
                      fontSize: 10,
                      letterSpacing: '0.08em',
                      color: 'var(--nb-text-secondary)',
                    }}
                  >
                    {formatLongDate(latestNote.date, locale)}
                  </p>
                </>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--nb-text-secondary)' }}>
                  {t('home.notesEmpty')}
                </p>
              )}
              <div className="home-card-footer">
                <Link
                  to="/notes"
                  className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm home-card-cta"
                >
                  <span>{t('notes.nav')}</span>
                </Link>
              </div>
            </div>
          </Chamfer>

          <Chamfer
            c={14}
            double
            line="var(--nb-home-card-line)"
            surface="var(--nb-bg-elevated)"
            className="home-card"
            style={{ height: '100%' }}
          >
            <Link to="/words" className="home-card-overlay" tabIndex={-1} aria-hidden="true" />
            <div className="home-card-content">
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
                  {termArabic ? (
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
                        overflowWrap: 'anywhere',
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
                  {meaningArabic ? (
                    <p
                      lang="ar"
                      dir="rtl"
                      className="nisbet-arabic-reading"
                      style={{
                        margin: '8px 0 0',
                        fontSize: 15,
                        color: 'var(--nb-text-secondary)',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {latestWord.meaning}
                    </p>
                  ) : (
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
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {latestWord.meaning}
                    </p>
                  )}
                </>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--nb-text-secondary)' }}>
                  {t('home.wordsEmpty')}
                </p>
              )}
              <div className="home-card-footer">
                {reviewWords.length > 0 ? (
                  <Link to="/words?review=1" className="nisbet-btn nisbet-btn--gold nisbet-btn--sm">
                    <span>{t('words.reviewAction')}</span>
                  </Link>
                ) : null}
                <Link
                  to="/words"
                  className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm home-card-cta"
                >
                  <span>{t('words.nav')}</span>
                </Link>
              </div>
            </div>
          </Chamfer>
        </div>

        <footer className="home-footer">
          <p className="home-motto">
            <span>{t('home.footerLocal')}</span>
            <span aria-hidden="true">·</span>
            <span>{t('home.footerFeed')}</span>
            <span aria-hidden="true">·</span>
            <span>{t('home.footerNoise')}</span>
          </p>
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            aria-haspopup="dialog"
            aria-keyshortcuts="?"
            className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm home-shortcuts-btn"
          >
            <kbd>?</kbd>
            <span>{t('home.shortcuts')}</span>
          </button>
        </footer>
      </main>

      <dialog
        ref={shortcutsDialogRef}
        className="home-shortcuts-dialog"
        aria-labelledby="home-shortcuts-title"
        onClose={() => setShortcutsOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setShortcutsOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setShortcutsOpen(false);
          }
        }}
      >
        <div className="nisbet-modal">
          <div className="nisbet-modal-inner">
            <h2
              id="home-shortcuts-title"
              ref={shortcutsTitleRef}
              tabIndex={-1}
              className="nisbet-modal-title"
            >
              {t('home.shortcutsTitle')}
            </h2>

            <p className="nisbet-overline home-shortcuts-group">{t('home.shortcutsGeneral')}</p>
            <dl className="home-shortcuts-list">
              <div>
                <dt>{t('home.shortcutFocusSearch')}</dt>
                <dd>
                  <kbd>/</kbd>
                  <kbd>{isApple ? '⌘K' : 'Ctrl K'}</kbd>
                </dd>
              </div>
              <div>
                <dt>{t('home.shortcutHelp')}</dt>
                <dd>
                  <kbd>?</kbd>
                </dd>
              </div>
              <div>
                <dt>{t('home.shortcutClear')}</dt>
                <dd>
                  <kbd>Esc</kbd>
                </dd>
              </div>
            </dl>

            <p className="nisbet-overline home-shortcuts-group">{t('home.shortcutsPlayer')}</p>
            <dl className="home-shortcuts-list">
              <div>
                <dt>{t('home.shortcutPlay')}</dt>
                <dd>
                  <kbd>Space</kbd>
                  <kbd>K</kbd>
                </dd>
              </div>
              <div>
                <dt>{t('home.shortcutSeek')}</dt>
                <dd>
                  <kbd>←</kbd>
                  <kbd>→</kbd>
                </dd>
              </div>
              <div>
                <dt>{t('home.shortcutMute')}</dt>
                <dd>
                  <kbd>M</kbd>
                </dd>
              </div>
              <div>
                <dt>{t('home.shortcutFullscreen')}</dt>
                <dd>
                  <kbd>F</kbd>
                </dd>
              </div>
            </dl>

            <div className="nisbet-modal-actions" style={{ marginTop: 20 }}>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
              >
                <span>
                  <X size={13} strokeWidth={1.9} aria-hidden="true" />
                  {t('home.shortcutsClose')}
                </span>
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}

/**
 * Hero atmosphere: the canonical 120px girih lattice (.nisbet-bg-girih)
 * masked radially so it dissolves toward the edges — no frame, no label,
 * nothing crossing the text.
 */
function HeroGirih() {
  const mask = 'radial-gradient(ellipse 65% 55% at 50% 34%, black 0%, transparent 72%)';
  return (
    <div
      aria-hidden="true"
      className="nisbet-bg-girih"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        maskImage: mask,
        WebkitMaskImage: mask,
      }}
    />
  );
}
