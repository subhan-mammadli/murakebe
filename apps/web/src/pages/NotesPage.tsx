import { BookMarked, Check, ChevronDown, Trash2, Undo2 } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageFooterNote, PageShell, Panel, SectionTitle, StatusBar } from '@/components/PageShell';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLanguage } from '@/i18n/useLanguage';
import { formatDay, localeFor } from '@/lib/format';
import {
  NOTE_MAX_CHARS,
  type Note,
  noteFor,
  removeNote,
  restoreNote,
  saveNote,
  useNotes,
} from '@/lib/notes';
import { dateKey } from '@/lib/tasks-core';

const AUTOSAVE_MS = 1200;

export function NotesPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = localeFor(language);
  const notes = useNotes();
  const today = dateKey();
  const existing = noteFor(notes, today);

  const [text, setText] = useState(existing?.text ?? '');
  const [dirty, setDirty] = useState(false);
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const dirtyRef = useRef(false);
  const lastSeen = useRef<number | undefined>(existing?.updatedAt);

  useDocumentTitle(`${t('notes.title')} — murakebe`);

  // Follow the stored note when it changes in another tab — but never while
  // the user has unsaved text in this one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: follow the stored note only when its stamp changes
  useEffect(() => {
    const stamp = existing?.updatedAt;
    if (stamp === lastSeen.current) return;
    lastSeen.current = stamp;
    if (!dirtyRef.current) setText(existing?.text ?? '');
  }, [existing?.updatedAt]);

  const commit = (value: string) => {
    const stamp = saveNote(today, value);
    lastSeen.current = stamp ?? undefined;
    dirtyRef.current = false;
    setDirty(false);
  };

  // Quiet autosave a moment after typing stops; empty text never auto-deletes
  // a stored note (removal is always explicit).
  useEffect(() => {
    if (!dirty || text.trim().length === 0) return;
    const timer = window.setTimeout(() => {
      const stamp = saveNote(today, text);
      lastSeen.current = stamp ?? undefined;
      dirtyRef.current = false;
      setDirty(false);
    }, AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [dirty, text, today]);

  // Warn before closing or reloading with unsaved text.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const changeText = (value: string) => {
    setText(value);
    dirtyRef.current = true;
    setDirty(true);
    if (notice) setNotice(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length === 0) return;
    commit(text);
  };

  const removeOne = (note: Note) => {
    const removed = removeNote(note.date);
    if (!removed) return;
    if (note.date === today) {
      setText('');
      dirtyRef.current = false;
      setDirty(false);
      lastSeen.current = undefined;
    }
    if (openDate === note.date) setOpenDate(null);
    setNotice({
      text: t('notes.removed'),
      undo: () => {
        restoreNote(removed);
        setNotice(null);
      },
    });
  };

  const past = useMemo(
    () => notes.filter((note) => note.date !== today).sort((a, b) => b.date.localeCompare(a.date)),
    [notes, today],
  );

  const todayLabel =
    dirty || (existing && text !== existing.text)
      ? t('notes.unsaved')
      : existing
        ? t('notes.saved')
        : null;

  return (
    <PageShell eyebrow={t('notes.eyebrow')} title={t('notes.title')} intro={t('notes.intro')}>
      {notice ? (
        <StatusBar>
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

      <Panel>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <p className="nisbet-overline" style={{ margin: 0 }}>
            {t('notes.today')}
          </p>
          <p style={{ margin: 0, fontSize: 11.5, color: 'var(--nb-text-secondary)' }}>
            {formatDay(today, locale, true)}
          </p>
        </div>

        <form onSubmit={submit} style={{ marginTop: 12 }}>
          <label htmlFor="note-today" className="nisbet-sr-only">
            {t('notes.today')}
          </label>
          <span className="nisbet-input nisbet-input--area">
            <textarea
              id="note-today"
              value={text}
              onChange={(event) => changeText(event.target.value)}
              onBlur={() => {
                if (dirty && text.trim().length > 0) commit(text);
              }}
              placeholder={t('notes.placeholder')}
              rows={7}
              maxLength={NOTE_MAX_CHARS}
              aria-describedby="note-count note-status"
            />
          </span>

          <div
            style={{
              marginTop: 10,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px 12px',
            }}
          >
            <button
              type="submit"
              disabled={!text.trim() || !dirty}
              className="nisbet-btn nisbet-btn--primary"
            >
              <Check size={14} strokeWidth={2} aria-hidden="true" />
              {t('notes.save')}
            </button>
            {existing ? (
              <button
                type="button"
                onClick={() => removeOne(existing)}
                className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm"
              >
                <Trash2 size={13} strokeWidth={1.9} aria-hidden="true" />
                {t('notes.removeToday')}
              </button>
            ) : null}
            <span
              id="note-count"
              className="nisbet-mono nisbet-nums"
              style={{
                marginInlineStart: 'auto',
                fontSize: 10.5,
                color: 'var(--nb-text-secondary)',
              }}
            >
              {t('notes.charCount', { count: text.length, max: NOTE_MAX_CHARS })}
            </span>
          </div>

          <p
            id="note-status"
            role="status"
            aria-live="polite"
            style={{
              margin: '8px 0 0',
              minHeight: '1.5em',
              fontSize: 11.5,
              lineHeight: 1.5,
              color: dirty ? 'var(--nb-text-primary)' : 'var(--nb-text-secondary)',
            }}
          >
            {todayLabel}
          </p>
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
              {past.length}
            </span>
          }
        >
          {t('notes.pastTitle')}
        </SectionTitle>

        {past.length === 0 ? (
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
            {t('notes.pastEmpty')}
          </p>
        ) : (
          <ul className="page-list" style={{ marginTop: 6 }}>
            {past.map((note) => {
              const open = openDate === note.date;
              const panelId = `note-panel-${note.date}`;
              return (
                <li key={note.date} style={{ display: 'block', padding: '4px 0' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 4 }}>
                    <button
                      type="button"
                      onClick={() => setOpenDate(open ? null : note.date)}
                      aria-expanded={open}
                      aria-controls={panelId}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        minHeight: 44,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '8px 0',
                        border: 0,
                        background: 'none',
                        textAlign: 'start',
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span
                          style={{
                            display: 'block',
                            fontSize: 13,
                            fontWeight: 500,
                            lineHeight: 1.45,
                            color: 'var(--nb-text-primary)',
                          }}
                        >
                          {formatDay(note.date, locale, true)}
                        </span>
                        <span
                          className="note-preview"
                          style={{
                            color: 'var(--nb-text-secondary)',
                          }}
                        >
                          {note.text.replace(/\s+/g, ' ')}
                        </span>
                      </span>
                      <ChevronDown
                        size={15}
                        strokeWidth={1.8}
                        aria-hidden="true"
                        style={{
                          flexShrink: 0,
                          color: 'var(--nb-text-secondary)',
                          transform: open ? 'rotate(180deg)' : undefined,
                          transition: 'transform 120ms var(--nb-ease-kamish)',
                        }}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeOne(note)}
                      aria-label={`${t('notes.removePast')} · ${formatDay(note.date, locale, true)}`}
                      title={t('notes.removePast')}
                      className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-icon-btn"
                      style={{ color: 'var(--nb-text-secondary)' }}
                    >
                      <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </div>
                  <div
                    id={panelId}
                    className="note-body"
                    hidden={!open}
                    style={{
                      display: open ? 'block' : 'none',
                      marginTop: open ? 2 : 0,
                      marginBottom: open ? 8 : 0,
                      whiteSpace: 'pre-wrap',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {note.text}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <PageFooterNote>{t('notes.localNote')}</PageFooterNote>
    </PageShell>
  );
}
