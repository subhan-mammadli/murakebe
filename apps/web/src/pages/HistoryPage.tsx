import { parseBlockRules } from '@murakebe/shared';
import { History as HistoryIcon, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { Notice } from '@/components/Notice';
import { PageShell, Panel } from '@/components/PageShell';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLanguage } from '@/i18n/useLanguage';
import { isEntryBlocked, useBlocking } from '@/lib/blocking';
import { clearHistory, type HistoryEntry, removeHistoryEntry, useHistory } from '@/lib/history';
import { formatClock } from '@/lib/utils';

type Bucket = 'today' | 'yesterday' | 'earlier';

const BUCKET_ORDER: Bucket[] = ['today', 'yesterday', 'earlier'];

function dayBucket(timestamp: number): Bucket {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const today = startOfToday.getTime();
  if (timestamp >= today) return 'today';
  if (timestamp >= today - 24 * 60 * 60 * 1000) return 'yesterday';
  return 'earlier';
}

function HistoryRow({
  entry,
  locale,
  onRemove,
}: {
  entry: HistoryEntry;
  locale: string;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const duration = entry.durationSeconds ?? 0;
  const progress = duration > 0 ? Math.min(1, entry.positionSeconds / duration) : 0;
  const resumable =
    entry.positionSeconds >= 10 && (duration === 0 || entry.positionSeconds < duration - 15);
  const bucket = dayBucket(entry.watchedAt);
  const watchedText = new Intl.DateTimeFormat(locale, {
    ...(bucket === 'today'
      ? { hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'short' }),
  }).format(new Date(entry.watchedAt));

  return (
    <li>
      <Link to={`/watch/${encodeURIComponent(entry.id)}`} className="history-row-link">
        <span className="history-row-thumb" aria-hidden="true">
          {entry.thumbnail ? (
            <img src={entry.thumbnail} alt="" loading="lazy" decoding="async" />
          ) : (
            <StarMark size={11} className="gold-text" />
          )}
          {duration > 0 ? (
            <span className="history-row-progress">
              <span style={{ width: `${progress * 100}%` }} />
            </span>
          ) : null}
        </span>

        <span className="history-row-text">
          <span className="history-row-title">{entry.title}</span>
          <span className="history-row-channel">{entry.channelName}</span>
          <span className="history-row-meta nisbet-nums">
            <span>{watchedText}</span>
            {resumable ? (
              <>
                <StarMark size={4} className="gold-text" aria-hidden="true" />
                <span className="gold-text">
                  {t('history.resumeAt', { time: formatClock(entry.positionSeconds) })}
                </span>
              </>
            ) : null}
          </span>
        </span>
      </Link>

      <button
        type="button"
        onClick={onRemove}
        aria-label={t('history.remove')}
        title={t('history.remove')}
        className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-icon-btn history-remove"
      >
        <Trash2 size={15} strokeWidth={1.7} aria-hidden="true" />
      </button>
    </li>
  );
}

export function HistoryPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const history = useHistory();
  const blocking = useBlocking();

  // Titles and channels the parent blocked disappear from history too. The
  // entries stay in storage so removing a rule brings them back.
  const entries = useMemo(() => {
    const rules = parseBlockRules(blocking.rules);
    if (rules.length === 0 && blocking.channels.length === 0) return history;
    return history.filter((entry) => !isEntryBlocked(entry, rules, blocking.channels));
  }, [history, blocking.rules, blocking.channels]);

  useDocumentTitle(`${t('history.title')} — murakebe`);

  const groups = BUCKET_ORDER.map((bucket) => ({
    bucket,
    entries: entries.filter((entry) => dayBucket(entry.watchedAt) === bucket),
  })).filter((group) => group.entries.length > 0);

  const clear = () => {
    if (window.confirm(t('history.clearConfirm'))) clearHistory();
  };

  return (
    <PageShell
      eyebrow={t('history.eyebrow')}
      title={t('history.title')}
      intro={t('history.intro')}
      width={860}
      aside={
        entries.length > 0 ? (
          <button
            type="button"
            onClick={clear}
            className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
          >
            <span>
              <Trash2 size={13} strokeWidth={1.7} aria-hidden="true" />
              <span>{t('history.clearAll')}</span>
            </span>
          </button>
        ) : undefined
      }
    >
      {entries.length === 0 ? (
        <Notice
          eyebrow={t('history.eyebrow')}
          title={t('history.emptyTitle')}
          message={t('history.emptyMessage')}
          action={
            <button
              type="button"
              className="nisbet-btn nisbet-btn--primary"
              onClick={() => navigate('/')}
            >
              {t('common.backToNiche')}
            </button>
          }
        />
      ) : (
        <>
          {groups.map((group) => (
            <section
              key={group.bucket}
              aria-labelledby={`history-${group.bucket}`}
              style={{ display: 'grid', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <HistoryIcon size={12} strokeWidth={1.7} className="gold-text" aria-hidden="true" />
                <h2
                  id={`history-${group.bucket}`}
                  className="nisbet-overline"
                  style={{ margin: 0 }}
                >
                  {t(`history.${group.bucket}`)}
                </h2>
                <span
                  className="nisbet-mono nisbet-nums"
                  style={{
                    marginInlineStart: 'auto',
                    fontSize: 10.5,
                    color: 'var(--nb-text-secondary)',
                  }}
                >
                  {group.entries.length}
                </span>
              </div>
              <Panel innerClassName="p-0">
                <ul className="history-list">
                  {group.entries.map((entry) => (
                    <HistoryRow
                      key={entry.id}
                      entry={entry}
                      locale={language}
                      onRemove={() => removeHistoryEntry(entry.id)}
                    />
                  ))}
                </ul>
              </Panel>
            </section>
          ))}

          <div
            className="nisbet-mono search-end-line"
            style={{ padding: '28px 0 0', fontSize: 10.5 }}
          >
            <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
            <span>{t('history.watched')}</span>
            <span className="nisbet-status-dot nisbet-status-dot--muted" aria-hidden="true" />
          </div>
        </>
      )}
    </PageShell>
  );
}
