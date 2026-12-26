import { BookMarked, Check, Languages, Plus, Search, Trash2, Undo2 } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { PageFooterNote, PageShell, Panel, SectionTitle, StatusBar } from '@/components/PageShell';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLanguage } from '@/i18n/useLanguage';
import { formatLongDate, formatShortDate, localeFor } from '@/lib/format';
import { dateKey } from '@/lib/tasks-core';
import {
  addWord,
  isArabicText,
  normalizeWordText,
  REVIEW_LIMIT,
  removeWord,
  restoreWord,
  reviewWord,
  unreviewWord,
  useWordReview,
  useWords,
  WORD_LIMIT,
  type Word,
} from '@/lib/words';

const LIST_INITIAL = 40;

function TermText({ text, size = 14 }: { text: string; size?: number }) {
  if (isArabicText(text)) {
    return (
      <span
        lang="ar"
        dir="rtl"
        className="arabic-reading"
        style={{
          display: 'inline-block',
          maxWidth: '100%',
          fontSize: size + 5,
          fontWeight: 400,
          lineHeight: 1.7,
          color: 'var(--nb-text-primary)',
          overflowWrap: 'anywhere',
          unicodeBidi: 'isolate',
        }}
      >
        {text}
      </span>
    );
  }
  return (
    <span
      style={{
        fontSize: size,
        fontWeight: 500,
        lineHeight: 1.45,
        color: 'var(--nb-text-primary)',
        overflowWrap: 'anywhere',
      }}
    >
      {text}
    </span>
  );
}

function MeaningText({ text, size = 12.5 }: { text: string; size?: number }) {
  if (isArabicText(text)) {
    return (
      <span
        lang="ar"
        dir="rtl"
        className="arabic-reading"
        style={{
          display: 'block',
          marginTop: 2,
          fontSize: size + 4,
          lineHeight: 1.75,
          color: 'var(--nb-text-secondary)',
          overflowWrap: 'anywhere',
        }}
      >
        {text}
      </span>
    );
  }
  return (
    <span
      style={{
        display: 'block',
        marginTop: 2,
        fontSize: size,
        lineHeight: 1.65,
        color: 'var(--nb-text-secondary)',
        overflowWrap: 'anywhere',
      }}
    >
      {text}
    </span>
  );
}

function ExampleText({ text }: { text: string }) {
  if (isArabicText(text)) {
    return (
      <span
        lang="ar"
        dir="rtl"
        className="arabic-reading"
        style={{
          display: 'block',
          marginTop: 4,
          fontSize: 16,
          lineHeight: 1.8,
          color: 'var(--nb-text-secondary)',
          overflowWrap: 'anywhere',
        }}
      >
        {text}
      </span>
    );
  }
  return (
    <span
      style={{
        display: 'block',
        marginTop: 4,
        fontSize: 11.5,
        fontStyle: 'italic',
        lineHeight: 1.6,
        color: 'var(--nb-text-secondary)',
        overflowWrap: 'anywhere',
      }}
    >
      {text}
    </span>
  );
}

type Notice = { text: string; tone?: 'error'; undo?: () => void };

export function WordsPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = localeFor(language);
  const words = useWords();
  const review = useWordReview();
  const [term, setTerm] = useState('');
  const [meaning, setMeaning] = useState('');
  const [example, setExample] = useState('');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [showAllWords, setShowAllWords] = useState(false);
  const [searchParams] = useSearchParams();
  const reviewDeepLink = searchParams.get('review') === '1';
  const [reviewExpanded, setReviewExpanded] = useState(reviewDeepLink);
  const termRef = useRef<HTMLInputElement>(null);

  useDocumentTitle(`${t('words.title')} — murakebe`);

  useEffect(() => {
    if (!reviewDeepLink) return;
    const heading = document.getElementById('words-review-title');
    if (!heading) return;
    heading.scrollIntoView({ block: 'start' });
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }, [reviewDeepLink]);

  const today = dateKey();
  const atLimit = words.length >= WORD_LIMIT;

  const filtered = useMemo(() => {
    const needle = normalizeWordText(query);
    const sorted = words.slice().sort((a, b) => b.addedAt - a.addedAt);
    if (!needle) return sorted;
    return sorted.filter(
      (word) =>
        normalizeWordText(word.term).includes(needle) ||
        normalizeWordText(word.meaning).includes(needle),
    );
  }, [words, query]);

  const shownWords = showAllWords ? filtered : filtered.slice(0, LIST_INITIAL);
  const shownReview = reviewExpanded ? review : review.slice(0, REVIEW_LIMIT);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = addWord(term, meaning, example);
    if (!result.ok) {
      setNotice({
        tone: 'error',
        text:
          result.reason === 'duplicate'
            ? t('words.duplicateError', { term: term.trim() })
            : result.reason === 'full'
              ? t('words.limitReached', { count: WORD_LIMIT })
              : t('words.invalidError'),
      });
      return;
    }
    const added = result.word;
    setTerm('');
    setMeaning('');
    setExample('');
    setNotice({
      text: t('words.added', { term: added.term }),
      undo: () => {
        removeWord(added.id);
        setNotice(null);
      },
    });
    termRef.current?.focus();
  };

  const removeOne = (word: Word) => {
    const removed = removeWord(word.id);
    if (!removed) return;
    setNotice({
      text: t('words.removed', { term: removed.term }),
      undo: () => {
        restoreWord(removed);
        setNotice(null);
      },
    });
  };

  const markReviewed = (word: Word) => {
    reviewWord(word.id);
    setNotice({
      text: t('words.markedReviewed', { term: word.term }),
      undo: () => {
        unreviewWord(word.id);
        setNotice(null);
      },
    });
  };

  const dateLabel = (word: Word) => {
    const added =
      word.addedOn === today
        ? t('words.addedToday')
        : t('words.addedOn', { date: formatLongDate(word.addedOn, locale) });
    return word.reviewedAt
      ? `${added} · ${t('words.reviewedOn', { date: formatShortDate(word.reviewedAt, locale) })}`
      : added;
  };

  return (
    <PageShell eyebrow={t('words.eyebrow')} title={t('words.title')} intro={t('words.intro')}>
      {notice ? (
        <StatusBar tone={notice.tone ?? 'info'}>
          <span>{notice.text}</span>
          {notice.undo ? (
            <button
              type="button"
              onClick={notice.undo}
              className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm"
              style={{ marginInlineStart: 'auto' }}
            >
              <Undo2 size={13} strokeWidth={1.9} aria-hidden="true" />
              {t('common.undo')}
            </button>
          ) : null}
        </StatusBar>
      ) : null}

      {review.length > 0 ? (
        <Panel>
          <SectionTitle
            id="words-review-title"
            icon={<Check size={16} strokeWidth={1.8} />}
            meta={
              <span className="nisbet-badge nisbet-badge--gold">
                {t('words.reviewPending', { count: review.length })}
              </span>
            }
          >
            {t('words.reviewTitle')}
          </SectionTitle>

          <ul className="page-list" style={{ marginTop: 6 }}>
            {shownReview.map((word) => (
              <li key={word.id} style={{ alignItems: 'flex-start', gap: 10 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <TermText text={word.term} />
                  <MeaningText text={word.meaning} />
                  {word.example ? <ExampleText text={word.example} /> : null}
                </div>
                <button
                  type="button"
                  onClick={() => markReviewed(word)}
                  aria-label={t('words.markReviewed', { term: word.term })}
                  className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
                  style={{ flexShrink: 0 }}
                >
                  <span>
                    <Check size={13} strokeWidth={2.2} aria-hidden="true" />
                    {t('words.reviewAction')}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {review.length > REVIEW_LIMIT ? (
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                onClick={() => setReviewExpanded((value) => !value)}
                aria-expanded={reviewExpanded}
                className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm"
              >
                {reviewExpanded
                  ? t('words.showLess')
                  : t('words.showMore', { count: review.length })}
              </button>
            </div>
          ) : null}
        </Panel>
      ) : null}

      <Panel>
        <SectionTitle
          icon={<Languages size={16} strokeWidth={1.7} />}
          meta={
            <span
              className="nisbet-mono nisbet-nums"
              style={{ fontSize: 11, color: 'var(--nb-text-secondary)' }}
            >
              {words.length} / {WORD_LIMIT}
            </span>
          }
        >
          {t('words.addTitle')}
        </SectionTitle>

        {atLimit ? (
          <div style={{ marginTop: 12 }}>
            <StatusBar tone="error">{t('words.limitReached', { count: WORD_LIMIT })}</StatusBar>
          </div>
        ) : null}

        <form onSubmit={submit} style={{ marginTop: 12, display: 'grid', gap: 10 }}>
          <div className="words-pair">
            <label className="nisbet-field">
              <span className="nisbet-field-label">{t('words.termPlaceholder')}</span>
              <span className="nisbet-input">
                <input
                  ref={termRef}
                  value={term}
                  onChange={(event) => setTerm(event.target.value)}
                  maxLength={120}
                  dir="auto"
                  autoComplete="off"
                  spellCheck={false}
                />
              </span>
            </label>
            <label className="nisbet-field">
              <span className="nisbet-field-label">{t('words.meaningPlaceholder')}</span>
              <span className="nisbet-input">
                <input
                  value={meaning}
                  onChange={(event) => setMeaning(event.target.value)}
                  maxLength={240}
                  dir="auto"
                  autoComplete="off"
                />
              </span>
            </label>
          </div>
          <label className="nisbet-field">
            <span className="nisbet-field-label">{t('words.examplePlaceholder')}</span>
            <span className="nisbet-input">
              <input
                value={example}
                onChange={(event) => setExample(event.target.value)}
                maxLength={400}
                dir="auto"
                autoComplete="off"
              />
            </span>
          </label>
          <div>
            <button
              type="submit"
              disabled={!term.trim() || !meaning.trim() || atLimit}
              className="nisbet-btn nisbet-btn--primary"
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
              {t('words.add')}
            </button>
          </div>
        </form>
      </Panel>

      <Panel>
        <SectionTitle
          icon={<BookMarked size={16} strokeWidth={1.7} />}
          meta={
            <span
              className="nisbet-mono nisbet-nums"
              style={{ fontSize: 11, color: 'var(--nb-text-secondary)' }}
            >
              {filtered.length}
            </span>
          }
        >
          {t('words.listTitle')}
        </SectionTitle>

        <div style={{ marginTop: 12 }}>
          <span className="nisbet-input">
            <Search size={14} strokeWidth={1.8} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('words.filterPlaceholder')}
              aria-label={t('words.filterPlaceholder')}
              type="search"
              dir="auto"
              autoComplete="off"
            />
          </span>
        </div>

        {filtered.length === 0 ? (
          <p
            style={{
              margin: '12px 0 0',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              lineHeight: 1.6,
              color: 'var(--nb-text-secondary)',
            }}
          >
            <StarMark size={5} className="gold-text" />
            {words.length === 0 ? t('words.empty') : t('words.noMatches', { query: query.trim() })}
          </p>
        ) : (
          <>
            <ul className="page-list" style={{ marginTop: 6 }}>
              {shownWords.map((word) => (
                <li key={word.id} style={{ alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <TermText text={word.term} />
                    <MeaningText text={word.meaning} />
                    {word.example ? <ExampleText text={word.example} /> : null}
                    <span
                      style={{
                        display: 'block',
                        marginTop: 6,
                        fontSize: 10.5,
                        lineHeight: 1.5,
                        letterSpacing: '0.02em',
                        color: 'var(--nb-text-secondary)',
                      }}
                    >
                      {dateLabel(word)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeOne(word)}
                    aria-label={t('words.remove', { term: word.term })}
                    title={t('words.remove', { term: word.term })}
                    className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-icon-btn"
                    style={{ color: 'var(--nb-text-secondary)' }}
                  >
                    <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {filtered.length > LIST_INITIAL ? (
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowAllWords((value) => !value)}
                  aria-expanded={showAllWords}
                  className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm"
                >
                  {showAllWords
                    ? t('words.showLess')
                    : t('words.showMore', { count: filtered.length })}
                </button>
              </div>
            ) : null}
          </>
        )}
      </Panel>

      <PageFooterNote>{t('words.localNote')}</PageFooterNote>
    </PageShell>
  );
}
