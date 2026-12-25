import type { SpiritualItem, SpiritualType } from '@murakebe/shared';
import { BookOpen, ChevronDown, Heart, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { type KeyboardEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageFooterNote, PageShell, Panel, StatusBar } from '@/components/PageShell';
import { StarMark } from '@/components/StarMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLanguage } from '@/i18n/useLanguage';
import { formatLongDate, localeFor } from '@/lib/format';
import { itemsOfType, refreshCatalog, useSpiritualCatalog } from '@/lib/spiritual';
import { cn } from '@/lib/utils';

const TYPES: Array<{ value: SpiritualType; icon: typeof BookOpen; key: string }> = [
  { value: 'dua', icon: Heart, key: 'dua' },
  { value: 'zikir', icon: Sparkles, key: 'zikir' },
  { value: 'hadis', icon: BookOpen, key: 'hadis' },
];

function ItemCard({ item }: { item: SpiritualItem }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const lang = language === 'tr' ? 'tr' : 'en';
  const text = item.text[lang];
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);
  const textId = `spiritual-text-${item.id}`;

  // Only offer the show-more toggle when the text is actually cut off. When
  // expanded the toggle stays (it collapses), so the measurement is kept.
  useLayoutEffect(() => {
    if (expanded) return;
    const element = textRef.current;
    if (!element || !text) return;
    const measure = () => setClamped(element.scrollHeight > element.clientHeight + 2);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded, text]);

  return (
    <Panel innerClassName="p-5 h-full" style={{ height: '100%' }}>
      <article style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h3 className="nisbet-overline" style={{ margin: 0 }}>
              {item.title[lang]}
            </h3>
            {item.arabic ? (
              <p
                dir="rtl"
                lang="ar"
                className="arabic-reading gold-text"
                style={{ margin: '12px 0 0', fontSize: 25, overflowWrap: 'anywhere' }}
              >
                {item.arabic}
              </p>
            ) : null}
            {item.transliteration ? (
              <p
                style={{
                  margin: '8px 0 0',
                  fontSize: 12,
                  fontStyle: 'italic',
                  lineHeight: 1.65,
                  color: 'var(--nb-text-secondary)',
                  overflowWrap: 'anywhere',
                }}
              >
                {item.transliteration[lang]}
              </p>
            ) : null}
          </div>
          {item.repeat ? (
            <span className="nisbet-badge nisbet-badge--gold nisbet-nums" style={{ flexShrink: 0 }}>
              {t('spiritual.repeatCount', { count: item.repeat })}
            </span>
          ) : null}
        </div>

        <p
          ref={textRef}
          id={textId}
          className={cn(!expanded && 'line-clamp-3')}
          style={{
            margin: '12px 0 0',
            whiteSpace: 'pre-wrap',
            fontSize: 13,
            lineHeight: 1.7,
            color: 'var(--nb-text-primary)',
            overflowWrap: 'anywhere',
          }}
        >
          {text}
        </p>
        {clamped || expanded ? (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            aria-controls={textId}
            className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm"
            style={{ alignSelf: 'flex-start', marginTop: 6, marginInlineStart: -12 }}
          >
            {expanded ? t('spiritual.less') : t('spiritual.more')}
            <ChevronDown
              size={14}
              strokeWidth={1.8}
              aria-hidden="true"
              style={{
                transform: expanded ? 'rotate(180deg)' : undefined,
                transition: 'transform 120ms var(--nb-ease-kamish)',
              }}
            />
          </button>
        ) : null}

        <p
          style={{
            margin: '14px 0 0',
            paddingTop: 12,
            borderTop: '1px solid var(--nb-divider)',
            fontSize: 11.5,
            lineHeight: 1.65,
            color: 'var(--nb-text-secondary)',
            overflowWrap: 'anywhere',
          }}
        >
          {item.source.url ? (
            <a
              href={item.source.url}
              target="_blank"
              rel="noreferrer"
              className="page-link"
              style={{ wordBreak: 'break-word' }}
            >
              {item.source.label[lang]}
            </a>
          ) : (
            item.source.label[lang]
          )}
        </p>
      </article>
    </Panel>
  );
}

export function SpiritualPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = localeFor(language);
  const catalog = useSpiritualCatalog();
  const [type, setType] = useState<SpiritualType>('dua');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const tabRefs = useRef<Record<SpiritualType, HTMLButtonElement | null>>({
    dua: null,
    zikir: null,
    hadis: null,
  });

  useDocumentTitle(`${t('spiritual.title')} — murakebe`);

  const items = useMemo(() => itemsOfType(catalog, type), [catalog, type]);

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshError(false);
    try {
      const ok = await refreshCatalog(true);
      if (!ok) setRefreshError(true);
    } catch {
      setRefreshError(true);
    } finally {
      setRefreshing(false);
    }
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = (index + 1) % TYPES.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (index - 1 + TYPES.length) % TYPES.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = TYPES.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextType = TYPES[next]?.value;
    if (!nextType) return;
    setType(nextType);
    tabRefs.current[nextType]?.focus();
  };

  const refreshButton = (
    <button
      type="button"
      onClick={() => void refresh()}
      disabled={refreshing}
      className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
    >
      <span>
        <RefreshCw
          size={13}
          strokeWidth={2}
          aria-hidden="true"
          className={refreshing ? 'page-spin' : undefined}
        />
        {refreshing ? t('spiritual.refreshing') : t('spiritual.refresh')}
      </span>
    </button>
  );

  return (
    <PageShell
      eyebrow={t('spiritual.eyebrow')}
      title={t('spiritual.title')}
      intro={t('spiritual.intro')}
      aside={refreshButton}
      width={860}
    >
      {refreshError ? <StatusBar tone="error">{t('spiritual.refreshError')}</StatusBar> : null}

      <div
        className="nisbet-tabs page-tabs"
        role="tablist"
        aria-label={t('spiritual.typeLabel')}
        style={{ justifySelf: 'start' }}
      >
        {TYPES.map((entry, index) => {
          const Icon = entry.icon;
          const active = type === entry.value;
          return (
            <button
              key={entry.value}
              ref={(node) => {
                tabRefs.current[entry.value] = node;
              }}
              id={`spiritual-tab-${entry.value}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="spiritual-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => setType(entry.value)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className={cn('nisbet-tab', active && 'nisbet-tab--active')}
            >
              <Icon size={13} strokeWidth={2} aria-hidden="true" />
              {t(`spiritual.${entry.key}` as 'spiritual.dua')}
            </button>
          );
        })}
      </div>

      <div id="spiritual-panel" role="tabpanel" aria-labelledby={`spiritual-tab-${type}`}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            padding: '0 4px',
            fontSize: 11,
            color: 'var(--nb-text-secondary)',
          }}
        >
          <span className="nisbet-nums">{t('spiritual.count', { count: items.length })}</span>
          {catalog.updatedAt ? (
            <>
              <StarMark size={4} className="gold-text" />
              <span>
                {t('spiritual.updated', {
                  date: formatLongDate(catalog.updatedAt.slice(0, 10), locale),
                })}
              </span>
            </>
          ) : null}
        </div>

        {items.length === 0 ? (
          <Panel innerClassName="px-5 py-8" style={{ marginTop: 14 }}>
            <p
              style={{
                margin: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12.5,
                lineHeight: 1.6,
                color: 'var(--nb-text-secondary)',
              }}
            >
              {refreshing ? (
                <Loader2 size={14} aria-hidden="true" className="page-spin" />
              ) : (
                <StarMark size={5} className="gold-text" />
              )}
              {t('spiritual.empty')}
            </p>
          </Panel>
        ) : (
          <div className="spiritual-grid" style={{ marginTop: 14 }}>
            {items.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </div>

      <PageFooterNote>{t('spiritual.sourceNote')}</PageFooterNote>
    </PageShell>
  );
}
