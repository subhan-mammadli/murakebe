import { Check, Languages, Plus, Search, Trash2 } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { GirihPattern } from '@/components/GirihPattern';
import { StarDivider } from '@/components/Ornament';
import { SiteHeader } from '@/components/SiteHeader';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { dateKey } from '@/lib/tasks-core';
import { addWord, removeWord, reviewWord, useWordReview, useWords, WORD_LIMIT } from '@/lib/words';

const INPUT =
  'w-full rounded-lg border border-line bg-surface/55 px-3.5 py-2 text-[13px] text-fg outline-none transition-colors placeholder:text-faint focus:border-gold/40';

const CARD = 'plaque relative rounded-[16px] p-5 sm:p-6';

export function WordsPage() {
  const { t } = useTranslation();
  const words = useWords();
  const review = useWordReview();
  const [term, setTerm] = useState('');
  const [meaning, setMeaning] = useState('');
  const [example, setExample] = useState('');
  const [query, setQuery] = useState('');

  useDocumentTitle(`${t('words.title')} — murakebe`);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('tr');
    const sorted = words.slice().sort((a, b) => b.addedAt - a.addedAt);
    if (!needle) return sorted;
    return sorted.filter(
      (word) =>
        word.term.toLocaleLowerCase('tr').includes(needle) ||
        word.meaning.toLocaleLowerCase('tr').includes(needle),
    );
  }, [words, query]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!term.trim() || !meaning.trim()) return;
    addWord(term, meaning, example);
    setTerm('');
    setMeaning('');
    setExample('');
  };

  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      <GirihPattern />
      <SiteHeader back />

      <main className="relative mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <p className="eyebrow">{t('words.eyebrow')}</p>
        <h1 className="mt-2 font-serif text-[34px] leading-none tracking-[-0.02em] text-fg sm:text-[40px]">
          {t('words.title')}
        </h1>
        <p className="mt-3 max-w-md text-[12px] leading-relaxed text-muted">{t('words.intro')}</p>

        <StarDivider className="mt-6" starSize={5} />

        <div className="mt-6 grid gap-4">
          {review.length > 0 ? (
            <section className={CARD}>
              <p className="eyebrow text-[9px] text-gold/75">{t('words.reviewTitle')}</p>
              <ul className="mt-2 divide-y divide-line/70">
                {review.map((word) => (
                  <li key={word.id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-fg">
                        {word.term}
                      </span>
                      <span className="block truncate text-[11.5px] text-muted">
                        {word.meaning}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => reviewWord(word.id)}
                      aria-label={t('words.markReviewed', { term: word.term })}
                      title={t('words.markReviewed', { term: word.term })}
                      className="grid h-7 w-7 place-items-center rounded-none border border-gold/35 text-gold transition-colors hover:bg-gold/10"
                    >
                      <Check size={12} strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className={CARD}>
            <div className="flex items-center gap-2">
              <Languages size={14} strokeWidth={1.7} className="text-gold/70" aria-hidden="true" />
              <h2 className="text-[12px] font-medium text-fg">{t('words.addTitle')}</h2>
              <span className="ml-auto text-[10.5px] tabular-nums text-faint">
                {words.length}/{WORD_LIMIT}
              </span>
            </div>
            <form onSubmit={submit} className="mt-3 space-y-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  value={term}
                  onChange={(event) => setTerm(event.target.value)}
                  placeholder={t('words.termPlaceholder')}
                  aria-label={t('words.termPlaceholder')}
                  maxLength={120}
                  className={INPUT}
                />
                <input
                  value={meaning}
                  onChange={(event) => setMeaning(event.target.value)}
                  placeholder={t('words.meaningPlaceholder')}
                  aria-label={t('words.meaningPlaceholder')}
                  maxLength={240}
                  className={INPUT}
                />
              </div>
              <input
                value={example}
                onChange={(event) => setExample(event.target.value)}
                placeholder={t('words.examplePlaceholder')}
                aria-label={t('words.examplePlaceholder')}
                maxLength={400}
                className={INPUT}
              />
              <button
                type="submit"
                disabled={!term.trim() || !meaning.trim() || words.length >= WORD_LIMIT}
                className="btn-gold disabled:opacity-60"
              >
                <Plus size={13} strokeWidth={2} aria-hidden="true" />
                {t('words.add')}
              </button>
            </form>
          </section>

          <section className={CARD}>
            <div className="flex items-center gap-2">
              <Search size={13} strokeWidth={1.8} className="text-muted" aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('words.filterPlaceholder')}
                aria-label={t('words.filterPlaceholder')}
                className="min-w-0 flex-1 bg-transparent text-[12.5px] text-fg outline-none placeholder:text-faint"
              />
              <span className="text-[10.5px] tabular-nums text-faint">{filtered.length}</span>
            </div>

            {filtered.length === 0 ? (
              <p className="mt-3 flex items-center gap-2 text-[12px] text-muted">
                <StarMark size={5} className="text-gold/55" />
                {t('words.empty')}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-line/70">
                {filtered.map((word) => (
                  <li key={word.id} className="group flex items-start gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[13px] font-medium text-fg">{word.term}</p>
                      <p className="break-words text-[12px] text-muted">{word.meaning}</p>
                      {word.example ? (
                        <p className="mt-0.5 break-words text-[11px] italic leading-relaxed text-faint">
                          {word.example}
                        </p>
                      ) : null}
                      <p className="mt-0.5 text-[10px] tracking-wide text-faint/80">
                        {word.addedOn === dateKey() ? t('words.addedToday') : word.addedOn}
                        {word.reviewedAt ? ` · ${t('words.reviewed')}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeWord(word.id)}
                      aria-label={t('words.remove', { term: word.term })}
                      title={t('words.remove', { term: word.term })}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-none text-faint opacity-70 transition-colors hover:bg-surface-2 hover:text-danger group-hover:opacity-100"
                    >
                      <Trash2 size={13} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <p className="mt-8 text-center text-[11px] leading-relaxed text-muted/80">
          {t('words.localNote')}
        </p>
      </main>
    </div>
  );
}
