import { BookMarked, Check, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { GirihPattern } from '@/components/GirihPattern';
import { StarDivider } from '@/components/Ornament';
import { SiteHeader } from '@/components/SiteHeader';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLanguage } from '@/i18n/useLanguage';
import { noteFor, removeNote, saveNote, useNotes } from '@/lib/notes';
import { dateKey } from '@/lib/tasks-core';
import { cn } from '@/lib/utils';

const INPUT =
  'w-full rounded-lg border border-line bg-surface/55 px-3.5 py-2 text-[13px] text-fg outline-none transition-colors placeholder:text-faint focus:border-gold/40';

const CARD = 'plaque relative rounded-[16px] p-5 sm:p-6';

function formatDay(date: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${date}T00:00:00`));
  } catch {
    return date;
  }
}

export function NotesPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = language === 'tr' ? 'tr-TR' : 'en-US';
  const notes = useNotes();
  const today = dateKey();
  const existing = noteFor(notes, today);

  const [text, setText] = useState(existing?.text ?? '');
  const [saved, setSaved] = useState(false);
  const [openDate, setOpenDate] = useState<string | null>(null);

  useDocumentTitle(`${t('notes.title')} — murakebe`);

  // A note written on another day/device tab is not silently overwritten.
  // biome-ignore lint/correctness/useExhaustiveDependencies: follow the stored note only when it changes
  useEffect(() => {
    setText(existing?.text ?? '');
  }, [existing?.updatedAt]);

  const past = useMemo(
    () => notes.filter((note) => note.date !== today).sort((a, b) => b.date.localeCompare(a.date)),
    [notes, today],
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    saveNote(today, text);
    setSaved(true);
  };

  return (
    <div className="relative flex min-h-svh flex-col overflow-x-clip">
      <GirihPattern />
      <SiteHeader back />

      <main className="relative mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <p className="eyebrow">{t('notes.eyebrow')}</p>
        <h1 className="mt-2 font-serif text-[34px] leading-none tracking-[-0.02em] text-fg sm:text-[40px]">
          {t('notes.title')}
        </h1>
        <p className="mt-3 max-w-md text-[12px] leading-relaxed text-muted">{t('notes.intro')}</p>

        <StarDivider className="mt-6" starSize={5} />

        <div className="mt-6 grid gap-4">
          <section className={CARD}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="eyebrow text-[9px] text-gold/75">{t('notes.today')}</p>
              <p className="text-[11px] text-faint">{formatDay(today, locale)}</p>
            </div>
            <form onSubmit={submit} className="mt-3">
              <label htmlFor="note-today" className="sr-only">
                {t('notes.today')}
              </label>
              <textarea
                id="note-today"
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setSaved(false);
                }}
                placeholder={t('notes.placeholder')}
                rows={7}
                maxLength={20_000}
                className={`${INPUT} min-h-[140px] resize-y leading-relaxed`}
              />
              <div className="mt-2 flex items-center gap-3">
                <button type="submit" className="btn-gold">
                  <Check size={13} strokeWidth={2} aria-hidden="true" />
                  {t('notes.save')}
                </button>
                {existing && text.trim().length === 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      removeNote(today);
                      setText('');
                      setSaved(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-danger/40 hover:text-danger"
                  >
                    <Trash2 size={11} strokeWidth={2} aria-hidden="true" />
                    {t('notes.removeToday')}
                  </button>
                ) : null}
                {saved ? (
                  <span role="status" className="text-[11px] text-gold-bright">
                    {t('notes.saved')}
                  </span>
                ) : (
                  <span className="text-[11px] text-faint">{t('notes.unsaved')}</span>
                )}
              </div>
            </form>
          </section>

          <section className={CARD}>
            <div className="flex items-center gap-2">
              <BookMarked size={14} strokeWidth={1.7} className="text-gold/70" aria-hidden="true" />
              <h2 className="text-[12px] font-medium text-fg">{t('notes.pastTitle')}</h2>
              <span className="ml-auto text-[10.5px] tabular-nums text-faint">{past.length}</span>
            </div>

            {past.length === 0 ? (
              <p className="mt-3 flex items-center gap-2 text-[12px] text-muted">
                <StarMark size={5} className="text-gold/55" />
                {t('notes.pastEmpty')}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-line/70">
                {past.map((note) => {
                  const open = openDate === note.date;
                  return (
                    <li key={note.date} className="py-2">
                      <button
                        type="button"
                        onClick={() => setOpenDate(open ? null : note.date)}
                        aria-expanded={open}
                        className="flex w-full items-center gap-2 text-left"
                      >
                        <span className="text-[12px] text-fg">{formatDay(note.date, locale)}</span>
                        <span className="min-w-0 flex-1 truncate text-[11px] text-faint">
                          {note.text.replace(/\s+/g, ' ').slice(0, 90)}
                        </span>
                        <ChevronDown
                          size={13}
                          strokeWidth={1.8}
                          className={cn(
                            'shrink-0 text-muted transition-transform',
                            open && 'rotate-180',
                          )}
                          aria-hidden="true"
                        />
                      </button>
                      {open ? (
                        <div className="mt-2 whitespace-pre-wrap rounded-lg border border-line bg-bg/40 p-3 text-[12px] leading-relaxed text-muted">
                          {note.text}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <p className="mt-8 text-center text-[11px] leading-relaxed text-muted/80">
          {t('notes.localNote')}
        </p>
      </main>
    </div>
  );
}
